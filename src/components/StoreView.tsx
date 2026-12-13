import { useEffect, useMemo, useState } from 'react'
import { Icon } from './Icon'
import {
  CATALOG,
  CATEGORIES,
  INCINERATION_YEN_PER_KG,
  STORES,
  catalogFor,
  expiryFor,
  CHILLED_GROUPS,
  HANDOVER_METHODS,
  HANDOVER_SLOTS,
  KG_PER_CRATE,
  templateEntries,
  type CatalogItem,
  type Category,
} from '../data'
import { canRegister, forecastCopy, sellableGrams, storeRegisteredKg } from '../engine'
import { formatDate, formatKg, formatYen } from '../format'
import { fmtMinute } from '../time'
import { useApp } from '../store'
import { AppShell, embedded, useNow, useDemoStep } from './AppShell'
import type { Group, Handover, RegisterInput, SurplusLot } from '../types'

interface DraftLine {
  key: string
  group: Group
  varietyCode: string
  varietyName: string
  unitId: string
  qty: number
  kg: number
  expiry: string
  expirySource: 'label' | 'manual'
  photo?: string
}

const EXPIRY_CHOICES = [
  { iso: '2026-12-14', label: 'Tomorrow' },
  { iso: '2026-12-15', label: '15 Dec' },
  { iso: '2026-12-16', label: '16 Dec +' },
]

/** Tonight's likely leftovers, counted in the item's pack unit (stands in for the store's stock system). */
function fromStock(storeId: string): DraftLine[] {
  return fromTemplate(storeId).map((line) => {
    const unit = catalogFor(line.group).units.find((u) => u.id !== 'kg')
    if (!unit) return line
    const qty = Math.max(1, Math.round(line.kg / unit.kg))
    return { ...line, unitId: unit.id, qty, kg: Math.round(qty * unit.kg * 100) / 100 }
  })
}

function fromTemplate(storeId: string): DraftLine[] {
  return templateEntries(storeId).map((entry) => {
    const item = catalogFor(entry.group)
    const variety =
      item.varieties.find((v) => entry.itemName.toLowerCase().includes(v.name.toLowerCase())) ?? item.varieties[0]
    return {
      key: `${entry.group}-${variety.code}`,
      group: entry.group,
      varietyCode: variety.code,
      varietyName: variety.name,
      unitId: 'kg',
      qty: entry.preKg,
      kg: entry.preKg,
      expiry: entry.expiry,
      expirySource: 'label' as const,
    }
  })
}

/** Shrink a camera photo so it fits in the shared state. */
function shrinkPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the photo'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Could not open the photo'))
      img.onload = () => {
        const size = 160
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, size / Math.max(img.width, img.height))
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.7))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export function StoreView() {
  const engine = useApp((state) => state.engine)
  const storeId = useApp((state) => state.selectedStoreId)
  const setSelectedStore = useApp((state) => state.setSelectedStore)
  const demoRunning = useApp((state) => state.demoRunning)
  const registerMany = useApp((state) => state.registerMany)
  const [tab, setTab] = useState<'add' | 'sent'>('add')
  const demoStep = useDemoStep()
  useEffect(() => {
    if (embedded && demoStep?.role === 'store') setTab(demoStep.storeTab ?? 'add')
  }, [demoStep])
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [open, setOpen] = useState<Group | null>(null)
  const [draft, setDraft] = useState<DraftLine[]>([])
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const [done, setDone] = useState<Handover | null>(null)

  useEffect(() => {
    setDraft(fromStock(storeId))
    setOpen(null)
    setMessage(null)
  }, [storeId])

  // A store app is signed in to one store. ?store=b opens another store's app.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('store')
    if (fromUrl && STORES.some((row) => row.id === fromUrl)) setSelectedStore(fromUrl)
  }, [setSelectedStore])

  // In the side-by-side video page, follow whichever store registered last.
  const lastStore = engine.lots[engine.lots.length - 1]?.storeId
  useEffect(() => {
    if (embedded && lastStore) setSelectedStore(lastStore)
  }, [lastStore, setSelectedStore])

  const closing = engine.clock === '21:00' && !engine.cutOffApplied
  useEffect(() => {
    if (closing) setTab('sent')
  }, [closing])

  const lots = engine.lots.filter((lot) => lot.storeId === storeId)
  const registeredKg = storeRegisteredKg(engine, storeId)
  const draftKg = draft.reduce((sum, line) => sum + line.kg, 0)
  const registerOpen = canRegister(engine)

  function submit(handover: Handover) {
    if (draft.length === 0) return
    const merged = new Map<Group, RegisterInput>()
    for (const line of draft) {
      const item = catalogFor(line.group)
      const prev = merged.get(line.group)
      const name = `${line.varietyName} ${item.name.toLowerCase()}`
      merged.set(line.group, {
        storeId,
        group: line.group,
        itemName: prev ? `${prev.itemName} + ${name}` : name,
        preKg: Math.round(((prev?.preKg ?? 0) + line.kg) * 100) / 100,
        expiry: prev && prev.expiry < line.expiry ? prev.expiry : line.expiry,
        sku: prev ? `${item.code}-MIX` : `${item.code}-${line.varietyCode}`,
        photo: line.photo ?? prev?.photo,
        expirySource: prev?.expirySource === 'manual' ? 'manual' : line.expirySource,
      })
    }
    const entries = [...merged.values()]
    const error = registerMany(entries, handover)
    if (error) return error
    setMessage({ ok: true, text: `Confirmed ${entries.length} ${entries.length === 1 ? 'item' : 'items'} · ${formatKg(draftKg)} kg. Buyers can order it now.` })
    setDraft([])
    setOpen(null)
    return null
  }

  const store = STORES.find((row) => row.id === storeId)
  const storeHeader = (
    <div className="mt-2 rounded-xl bg-white/15 px-3 py-2">
      <p className="text-sm font-semibold">{store?.name}</p>
      <p className="text-[11px] text-white/75">Signed in as night manager · handover at {store?.address}</p>
    </div>
  )

  return (
    <AppShell
      role="store"
      appName="Yoake for Stores"
      top={storeHeader}
      tabs={[
        { id: 'add', label: 'Add surplus', icon: 'plus' },
        { id: 'sent', label: 'Sent tonight', icon: 'package', badge: lots.length },
      ]}
      active={tab}
      onTab={(id) => setTab(id as 'add' | 'sent')}
    >
      {engine.banner && (
        <p data-testid="banner" className="mb-3 rounded-2xl bg-night px-3 py-2.5 text-xs leading-relaxed text-cream">
          {engine.banner}
        </p>
      )}

      {tab === 'add' && (
        <div className="space-y-4">
          {!registerOpen ? (
            <p className="rounded-2xl bg-paper p-4 text-sm">
              Registration for tonight is closed. Check <b>Sent tonight</b> to confirm what is really left.
            </p>
          ) : (
            <>
              <div>
                <h2 className="font-display text-xl">Tonight’s likely leftovers</h2>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">
                  Pre-filled from the store’s stock system at 16:00: items near use-by that usually don’t sell out. Fix the counts and send.
                </p>
                <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-paper p-1">
                  {CATEGORIES.map((c) => {
                    const count = draft.filter((line) => catalogFor(line.group).category === c.id).length
                    const active = (category === 'all' ? 'produce' : category) === c.id
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`rounded-full py-2 text-sm font-semibold ${active ? 'bg-night text-cream' : 'text-muted'}`}
                      >
                        {c.label} <span className="tabular-nums opacity-70">{count}</span>
                      </button>
                    )
                  })}
                </div>
                <ul className="mt-2 divide-y divide-line rounded-2xl bg-paper px-3">
                  {CATALOG.filter((item) => item.category === (category === 'all' ? 'produce' : category)).map((item) => {
                    const unit = item.units.find((u) => u.id !== 'kg') ?? item.units[0]
                    const line = draft.find((row) => row.group === item.group)
                    const qty = line ? Math.round(line.kg / unit.kg) : 0
                    const listed = lots.some((lot) => lot.group === item.group)
                    const setQty = (next: number) =>
                      setDraft((current) => {
                        const rest = current.filter((row) => row.group !== item.group)
                        if (next <= 0) return rest
                        const variety = line ? { code: line.varietyCode, name: line.varietyName } : item.varieties[0]
                        return [
                          ...rest,
                          {
                            key: `${item.group}-${variety.code}`,
                            group: item.group,
                            varietyCode: variety.code,
                            varietyName: variety.name,
                            unitId: unit.id,
                            qty: next,
                            kg: Math.round(next * unit.kg * 100) / 100,
                            expiry: line?.expiry ?? expiryFor(storeId, item.group),
                            expirySource: line?.expirySource ?? 'label',
                            photo: line?.photo,
                          },
                        ]
                      })
                    return (
                      <li key={item.group} className={`flex items-center gap-3 py-2.5 ${qty ? '' : 'opacity-60'}`}>
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: item.tint }}>
                          <Icon name={item.icon} size={22} />
                        </span>
                        <button type="button" disabled={demoRunning} onClick={() => setOpen(open === item.group ? null : item.group)} className="min-w-0 flex-1 text-left">
                          <p className="truncate text-sm font-semibold">
                            {item.name}
                            {listed && <span className="ml-1 text-[10px] font-semibold text-matcha">✓ sent</span>}
                          </p>
                          <p className="truncate text-[11px] text-muted">
                            {line ? `${line.varietyName} · ${unit.label} · use by ${formatDate(line.expiry)}` : `none tonight · ${unit.label}`}
                          </p>
                        </button>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button type="button" disabled={demoRunning || !qty} aria-label={`One less ${item.name}`} onClick={() => setQty(qty - 1)} className="h-9 w-9 rounded-full bg-cream text-lg disabled:opacity-40">
                            −
                          </button>
                          <span className="w-7 text-center text-lg font-semibold tabular-nums">{qty}</span>
                          <button type="button" disabled={demoRunning} aria-label={`One more ${item.name}`} onClick={() => setQty(qty + 1)} className="h-9 w-9 rounded-full bg-night text-lg text-cream">
                            +
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-1.5 text-[11px] text-muted">Tap a name to change the type, date or add a photo. Same item codes at every store.</p>
              </div>

              {open && (
                <ItemEditor
                  key={`${storeId}-${open}`}
                  item={catalogFor(open)}
                  storeId={storeId}
                  onAdd={(line) => {
                    setDraft((current) => [...current.filter((row) => row.group !== line.group), line])
                    setOpen(null)
                    setMessage(null)
                  }}
                />
              )}

              <div className="rounded-2xl bg-paper p-3 shadow-sm">
                <p className="text-sm font-semibold">To send ({draft.length})</p>
                {draft.length === 0 ? (
                  <button
                    type="button"
                    disabled={demoRunning}
                    onClick={() => setDraft(fromStock(storeId))}
                    className="mt-2 w-full rounded-full bg-cream py-2 text-sm font-semibold"
                  >
                    Reload tonight’s suggestions
                  </button>
                ) : (
                  <ul className="mt-1 divide-y divide-line">
                    {draft.map((line) => {
                      const item = catalogFor(line.group)
                      return (
                        <li key={line.key} className="flex items-center gap-2 py-1.5">
                          {line.photo ? (
                            <img src={line.photo} alt="" className="h-8 w-8 rounded-lg object-cover" />
                          ) : (
                            <span className="grid h-8 w-8 place-items-center rounded-lg text-lg" style={{ background: item.tint }}>
                              <Icon name={item.icon} size={22} />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">
                              {item.name} · {line.varietyName}
                            </p>
                            <p className="text-[10px] text-muted">
                              {item.code}-{line.varietyCode} · use by {formatDate(line.expiry)}
                            </p>
                          </div>
                          <span className="text-sm font-semibold tabular-nums">{formatKg(line.kg)} kg</span>
                          <button
                            type="button"
                            aria-label={`Remove ${item.name}`}
                            onClick={() => setDraft((current) => current.filter((row) => row.key !== line.key))}
                            className="px-1 text-muted"
                          >
                            ×
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                <button
                  type="button"
                  data-testid="send-surplus"
                  disabled={demoRunning || draft.length === 0}
                  onClick={() => setReviewing(true)}
                  className="mt-2 min-h-12 w-full rounded-full bg-ink font-semibold text-white disabled:opacity-40"
                >
                  Next: handover · {formatKg(draftKg)} kg
                </button>
                {message && <p className={`mt-2 text-xs font-semibold ${message.ok ? 'text-matcha' : 'text-persimmon'}`}>{message.text}</p>}
              </div>
            </>
          )}
          <p className="rounded-2xl border border-line px-3 py-2.5 text-xs leading-relaxed text-muted">
            <b className="text-ink">Pickup:</b> you don't book anything. A driver collects everything you send between 21:00 and
            23:00 and takes it to the hub kitchen. Items stay on your shelf until then.
          </p>
        </div>
      )}

      {reviewing && (
        <ConfirmSheet
          draft={draft}
          storeId={storeId}
          existing={engine.handovers?.[storeId]}
          onClose={() => setReviewing(false)}
          onConfirm={(handover) => {
            const error = submit(handover)
            if (error) return error
            setReviewing(false)
            setDone(engine.handovers?.[storeId] ? { ...handover, code: engine.handovers[storeId].code } : handover)
            return null
          }}
        />
      )}
      {done && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={() => setDone(null)}>
          <div className="rise mx-auto w-full max-w-[440px] rounded-t-3xl bg-white p-5 text-center" onClick={(event) => event.stopPropagation()}>
            <p className="text-4xl">✓</p>
            <h3 className="mt-1 text-xl font-bold">Supply confirmed</h3>
            <p className="mt-1 text-sm text-muted">Buyers can order dishes from it now. Keep it on the shelf until handover.</p>
            <div className="mt-4 rounded-2xl bg-cream p-3 text-sm">
              <p>
                {done.method === 'driver' ? 'Driver at the back door' : 'Your return truck'} · <b>{done.slot}</b>
              </p>
              <p className="mt-1 text-muted">
                {done.crates} crates ({done.chilled} chilled) · {formatKg(done.kg)} kg
              </p>
              <p className="mt-3 text-xs text-muted">Handover code — the driver must show this</p>
              <p className="font-display text-4xl tracking-[0.3em]">{done.code}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDone(null)
                setTab('sent')
              }}
              className="mt-4 min-h-12 w-full rounded-full bg-ink font-semibold text-white"
            >
              Track handover
            </button>
          </div>
        </div>
      )}

      {tab === 'sent' && (
        <div className="space-y-3">
          <HandoverTracker storeId={storeId} />
          <div className="rounded-2xl bg-night p-4 text-cream">
            <p className="text-[11px] uppercase tracking-wide text-cream/70">Sent tonight</p>
            <p className="font-display text-3xl">{formatKg(registeredKg)} kg</p>
            <p className="text-xs text-cream/80">{formatYen(registeredKg * INCINERATION_YEN_PER_KG)} incineration fee avoided</p>
          </div>
          {closing && (
            <p className="rounded-2xl bg-gold/30 px-3 py-2.5 text-sm">
              Closing time. Weigh what is really left and confirm each item before 22:00.
            </p>
          )}
          {lots.length === 0 && <p className="text-sm text-muted">Nothing sent yet.</p>}
          {lots.map((lot) => (
            <LotCard key={lot.id} lot={lot} />
          ))}
        </div>
      )}
    </AppShell>
  )
}

function ItemEditor({ item, storeId, onAdd }: { item: CatalogItem; storeId: string; onAdd: (line: DraftLine) => void }) {
  const countUnits = item.units.filter((u) => u.id !== 'kg')
  const units = [...countUnits, item.units.find((u) => u.id === 'kg') ?? item.units[0]]
  const chilled = CHILLED_GROUPS.includes(item.group)
  const [variety, setVariety] = useState(item.varieties[0])
  const [unitId, setUnitId] = useState(countUnits[0]?.id ?? 'kg')
  const [qty, setQty] = useState(1)
  const [expiry, setExpiry] = useState(expiryFor(storeId, item.group))
  const [expirySource, setExpirySource] = useState<'label' | 'manual'>(chilled ? 'manual' : 'label')
  const [photo, setPhoto] = useState<string | undefined>()
  const [photoError, setPhotoError] = useState<string | null>(null)
  const unit = units.find((u) => u.id === unitId) ?? units[0]
  const step = unit.id === 'kg' ? 0.5 : 1
  const kg = useMemo(() => Math.round(qty * unit.kg * 100) / 100, [qty, unit])
  const quick = unit.id === 'kg' ? [1, 2, 5, 10] : [1, 3, 5, 10]

  return (
    <div className="rise rounded-2xl border border-line bg-paper p-3">
      <div className="flex items-center gap-3">
        <span className="grid h-14 w-14 place-items-center rounded-2xl text-3xl" style={{ background: item.tint }}>
          <Icon name={item.icon} size={22} />
        </span>
        <div>
          <p className="font-display text-2xl leading-tight">{item.name}</p>
          <p className="text-xs text-muted">
            Standard code {item.code}-{variety.code}
          </p>
        </div>
      </div>


      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Type</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {item.varieties.map((v) => (
          <button
            key={v.code}
            type="button"
            onClick={() => setVariety(v)}
            className={`rounded-full px-3 py-1.5 text-sm ${variety.code === v.code ? 'bg-night text-cream' : 'bg-white'}`}
          >
            {v.name}
          </button>
        ))}
      </div>

      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">How many are left on the shelf</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {units.map((u) => (
          <button
            key={u.id}
            type="button"
            onClick={() => {
              setUnitId(u.id)
              setQty(u.id === 'kg' ? Math.max(0.5, Math.round(kg * 2) / 2) : Math.max(1, Math.round(kg / u.kg)))
            }}
            className={`rounded-full px-3 py-1.5 text-sm ${unitId === u.id ? 'bg-matcha text-white' : 'bg-white'}`}
          >
            {u.id === 'kg' ? 'kg (loose, weighed)' : u.label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="h-11 w-11 rounded-full bg-white text-xl" onClick={() => setQty((q) => Math.max(step, Math.round((q - step) * 10) / 10))}>
          −
        </button>
        <input
          className="h-11 w-20 rounded-xl border border-line bg-white text-center text-lg font-semibold"
          type="number"
          inputMode="decimal"
          min={step}
          step={step}
          value={qty}
          aria-label={`${item.name} amount in ${unit.label}`}
          onChange={(event) => setQty(Math.max(0, Number(event.target.value)))}
        />
        <button type="button" className="h-11 w-11 rounded-full bg-white text-xl" onClick={() => setQty((q) => Math.round((q + step) * 10) / 10)}>
          +
        </button>
        {quick.map((n) => (
          <button key={n} type="button" onClick={() => setQty(n)} className="h-9 rounded-full bg-white px-3 text-sm">
            {n}
          </button>
        ))}
        <span className="ml-auto text-sm text-muted">
          ≈ <b className="text-lg text-ink tabular-nums">{formatKg(kg)} kg</b>
        </span>
      </div>
      <p className="mt-1 text-[11px] text-muted">Count packs, no scale needed. The kitchen weighs everything on arrival.</p>

      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Use by</p>
      {chilled ? (
        <p className="mt-1 text-[11px] text-muted">Meat and fish: copy the earliest date printed on the packs.</p>
      ) : (
        <p className="mt-1 text-[11px] text-muted">
          {item.category === 'bakery' ? 'Bakery' : 'Produce'} uses the standard shelf life: <b>{formatDate(expiryFor(storeId, item.group))}</b>. Change it only if
          it looks worse.
        </p>
      )}
      <div className="mt-1 flex flex-wrap gap-2">
        {EXPIRY_CHOICES.map((choice) => (
          <button
            key={choice.iso}
            type="button"
            onClick={() => {
              setExpiry(choice.iso)
              setExpirySource(chilled ? 'label' : 'manual')
            }}
            className={`rounded-full px-3 py-1.5 text-sm ${expiry === choice.iso ? 'bg-night text-cream' : 'bg-white'}`}
          >
            {choice.label}
          </button>
        ))}
      </div>

      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Photo (optional)</p>
      <div className="mt-1 flex items-center gap-3">
        {photo && <img src={photo} alt={`${item.name} surplus`} className="h-16 w-16 rounded-xl object-cover" />}
        <label className="cursor-pointer rounded-full bg-paper px-4 py-2 text-sm font-semibold">
          {photo ? 'Retake' : 'Take a photo'}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={async (event) => {
              const file = event.target.files?.[0]
              if (!file) return
              try {
                setPhoto(await shrinkPhoto(file))
                setPhotoError(null)
              } catch (error) {
                setPhotoError(error instanceof Error ? error.message : 'Photo failed')
              }
            }}
          />
        </label>
        <span className="text-xs text-muted">Helps the kitchen check quality before pickup.</span>
      </div>
      {photoError && <p className="mt-1 text-sm text-persimmon">{photoError}</p>}

      <button
        type="button"
        disabled={kg <= 0}
        data-testid="add-item"
        onClick={() =>
          onAdd({
            key: `${item.group}-${variety.code}`,
            group: item.group,
            varietyCode: variety.code,
            varietyName: variety.name,
            unitId,
            qty,
            kg,
            expiry,
            expirySource,
            photo,
          })
        }
        className="mt-4 min-h-12 w-full rounded-full bg-night font-semibold text-cream disabled:opacity-40"
      >
        Add {formatKg(kg)} kg to the list
      </button>
    </div>
  )
}

function LotCard({ lot }: { lot: SurplusLot }) {
  const engine = useApp((state) => state.engine)
  const demoRunning = useApp((state) => state.demoRunning)
  const confirmKg = useApp((state) => state.confirmKg)
  const item = catalogFor(lot.group)
  const unit = item.units.find((u) => u.id !== 'kg') ?? item.units[0]
  const packsOf = (kg: number) => Math.round(kg / unit.kg)
  const [packs, setPacks] = useState(packsOf(lot.preKg))
  const [error, setError] = useState<string | null>(null)
  const confirming = engine.clock === '21:00' && !engine.cutOffApplied && lot.confirmedKg == null

  return (
    <article id={`lot-${lot.storeId}-${lot.group}`} className="rounded-3xl border border-line bg-paper p-4 shadow-sm">
      <div className="flex items-center gap-3">
        {lot.photo ? (
          <img src={lot.photo} alt="" className="h-12 w-12 rounded-xl object-cover" />
        ) : (
          <span className="grid h-12 w-12 place-items-center rounded-xl text-2xl" style={{ background: item.tint }}>
            <Icon name={item.icon} size={22} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{lot.itemName}</p>
          <p className="text-xs text-muted">
            {lot.sku ?? item.code} · use by {formatDate(lot.expiry)}{' '}
            {lot.expirySource === 'manual' ? (
              <span className="text-persimmon">· date changed by staff, kitchen checks</span>
            ) : (
              <span className="text-matcha">· date checked ✓</span>
            )}
          </p>
        </div>
        <p className="text-right font-display text-xl leading-tight">
          {packsOf(lot.preKg)}
          <span className="block text-[10px] font-normal text-muted">{unit.label.split(' (')[0]}s · {formatKg(lot.preKg)} kg</span>
        </p>
      </div>
      <p className="mt-2 text-sm">Sellable tonight: {formatKg(sellableGrams(lot, engine.history) / 1000)} kg</p>
      {lot.reservedG > 0 && <p className="text-sm">{formatKg(lot.reservedG / 1000)} kg promised to orders</p>}
      {lot.confirmedKg != null && (
        <p className="text-sm font-semibold text-matcha">
          Counted at closing: {packsOf(lot.confirmedKg)} {unit.label.split(' (')[0]}s ({formatKg(lot.confirmedKg)} kg)
        </p>
      )}
      {confirming && (
        <form
          className="mt-3 rounded-2xl bg-cream p-3"
          onSubmit={(event) => {
            event.preventDefault()
            setError(confirmKg(lot.id, Math.round(packs * unit.kg * 100) / 100))
          }}
        >
          <p className="text-sm font-semibold">Closing count: how many are really left?</p>
          <div className="mt-2 flex items-center gap-2">
            <button type="button" disabled={demoRunning || packs <= 0} onClick={() => setPacks((n) => Math.max(0, n - 1))} className="h-10 w-10 rounded-full bg-white text-lg">
              −
            </button>
            <span className="w-10 text-center text-xl font-semibold tabular-nums" aria-label={`Packs of ${lot.itemName} left`}>
              {packs}
            </span>
            <button type="button" disabled={demoRunning} onClick={() => setPacks((n) => n + 1)} className="h-10 w-10 rounded-full bg-white text-lg">
              +
            </button>
            <span className="text-xs text-muted">{unit.label}</span>
            <button type="submit" disabled={demoRunning} className="ml-auto rounded-full bg-night px-4 py-2 text-sm font-semibold text-cream">
              Confirm
            </button>
          </div>
        </form>
      )}
      <p className="mt-2 text-xs leading-relaxed text-muted">{forecastCopy(engine, lot.storeId, lot.group)}</p>
      {error && <p className="mt-1 text-sm font-semibold text-persimmon">{error}</p>}
    </article>
  )
}

function ConfirmSheet({
  draft,
  storeId,
  existing,
  onClose,
  onConfirm,
}: {
  draft: DraftLine[]
  storeId: string
  existing?: Handover
  onClose: () => void
  onConfirm: (handover: Handover) => string | null
}) {
  const [method, setMethod] = useState<Handover['method']>(existing?.method ?? 'driver')
  const [slot, setSlot] = useState(existing?.slot ?? HANDOVER_SLOTS[0])
  const [staff, setStaff] = useState(existing?.staff ?? 'Night manager')
  const [error, setError] = useState<string | null>(null)
  const kg = draft.reduce((sum, line) => sum + line.kg, 0)
  const chilledKg = draft.filter((line) => CHILLED_GROUPS.includes(line.group)).reduce((sum, line) => sum + line.kg, 0)
  const chilled = Math.ceil(chilledKg / KG_PER_CRATE)
  const crates = chilled + Math.ceil((kg - chilledKg) / KG_PER_CRATE)
  const store = STORES.find((row) => row.id === storeId)

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="rise mx-auto max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-t-3xl bg-white p-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold">Confirm tonight's supply</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-cream">
            ×
          </button>
        </div>
        <p className="text-xs text-muted">{store?.name} → Hub Sakai kitchen</p>

        <h4 className="mt-4 text-sm font-bold">1. Quantities</h4>
        <ul className="mt-1 divide-y divide-line rounded-2xl border border-line px-3">
          {draft.map((line) => {
            const item = catalogFor(line.group)
            return (
              <li key={line.key} className="flex items-center justify-between py-2 text-sm">
                <span>
                  <Icon name={item.icon} size={14} className="inline" /> {item.name} · {line.varietyName}
                  {CHILLED_GROUPS.includes(line.group) && <span className="ml-1 text-[10px] text-[#2a6fb0]">❄ chilled</span>}
                </span>
                <span className="font-semibold tabular-nums">{formatKg(line.kg)} kg</span>
              </li>
            )
          })}
        </ul>
        <p className="mt-1 text-[11px] text-muted">An estimate is fine. You confirm the real weight at 21:00 closing.</p>

        <h4 className="mt-4 text-sm font-bold">2. How it gets to the kitchen</h4>
        <div className="mt-1 divide-y divide-line rounded-2xl border border-line">
          {HANDOVER_METHODS.map((option) => (
            <label key={option.id} className="flex cursor-pointer items-start gap-3 px-3 py-2.5">
              <input type="radio" className="mt-1 accent-black" checked={method === option.id} onChange={() => setMethod(option.id)} />
              <span>
                <span className="block text-sm font-semibold">{option.label}</span>
                <span className="block text-xs text-muted">{option.detail}</span>
              </span>
            </label>
          ))}
        </div>

        <h4 className="mt-4 text-sm font-bold">3. Handover time</h4>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {HANDOVER_SLOTS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setSlot(option)}
              className={`rounded-xl border px-3 py-2 text-sm font-semibold ${slot === option ? 'border-ink bg-ink text-white' : 'border-line'}`}
            >
              {option}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-muted">After your 21:00 closing count. The kitchen starts cooking at 23:00.</p>

        <h4 className="mt-4 text-sm font-bold">4. Packing</h4>
        <div className="mt-1 rounded-2xl bg-cream p-3 text-sm">
          <p>
            <b>{crates}</b> crates · {chilled} of them chilled (meat & fish, keep at 10°C or below)
          </p>
          <p className="mt-1 text-xs text-muted">Use the blue Yoake crates. One crate holds about {KG_PER_CRATE} kg. Labels print from the Sent tab.</p>
        </div>
        <label className="mt-3 block text-sm font-bold">
          5. Who hands it over
          <input value={staff} onChange={(event) => setStaff(event.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-base font-normal" />
        </label>

        <div className="mt-4 flex items-center justify-between text-sm">
          <span>Total</span>
          <span className="font-bold">
            {draft.length} items · {formatKg(kg)} kg
          </span>
        </div>
        {error && <p className="mt-2 text-sm font-semibold text-persimmon">{error}</p>}
        <button
          type="button"
          data-testid="confirm-supply"
          onClick={() => {
            const code = String(1000 + Math.floor(Math.random() * 9000))
            setError(onConfirm({ method, slot, crates, chilled, staff: staff.trim() || 'Store staff', code, kg: Math.round(kg * 10) / 10 }))
          }}
          className="mt-3 min-h-12 w-full rounded-full bg-persimmon font-semibold text-white"
        >
          Confirm supply · {formatKg(kg)} kg
        </button>
        <p className="mt-2 text-center text-[11px] text-muted">Once confirmed, buyers can order dishes made from it.</p>
      </div>
    </div>
  )
}

function slotStart(slot: string) {
  const [h, m] = slot.split('–')[0].split(':').map(Number)
  return h * 60 + m
}

/** Uber-style status for the store: what happens next with tonight's crates. */
function HandoverTracker({ storeId }: { storeId: string }) {
  const engine = useApp((state) => state.engine)
  const now = useNow()
  const handover = engine.handovers?.[storeId]
  const hasLots = engine.lots.some((lot) => lot.storeId === storeId)
  if (!hasLots) return null
  const h = handover ?? { method: 'driver', slot: '21:00–21:30', crates: 0, chilled: 0, staff: 'Store staff', code: '—', kg: 0 }
  const start = slotStart(h.slot)
  const steps = [
    { label: 'Supply confirmed', at: 0 },
    { label: 'Closing count (weigh)', at: 1260 },
    { label: h.method === 'driver' ? 'Driver arriving' : 'Loading the truck', at: Math.max(start, 1261) },
    { label: 'Handed over', at: start + 30 },
    { label: 'Checked in at the kitchen', at: 1380 },
  ]
  const current = steps.filter((step) => now >= step.at).length - 1
  return (
    <div className="rounded-2xl bg-white p-3 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-muted">Handover</p>
          <p className="font-bold">
            {h.method === 'driver' ? 'Driver pickup' : 'Return truck'} · {h.slot}
          </p>
          <p className="text-xs text-muted">
            {h.crates ? `${h.crates} crates (${h.chilled} chilled) · ` : ''}
            {h.staff}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] text-muted">Code</p>
          <p className="font-display text-2xl tracking-widest">{h.code}</p>
        </div>
      </div>
      <ol className="mt-3 space-y-2">
        {steps.map((step, index) => (
          <li key={step.label} className="flex items-center gap-2 text-sm">
            <span
              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] ${
                index < current ? 'bg-[#06c167] text-white' : index === current ? 'live-dot bg-ink text-white' : 'bg-line'
              }`}
            >
              {index < current ? '✓' : ''}
            </span>
            <span className={index <= current ? 'font-semibold' : 'text-muted'}>{step.label}</span>
            {step.at > 0 && <span className="ml-auto text-xs text-muted tabular-nums">{fmtMinute(step.at)}</span>}
          </li>
        ))}
      </ol>
    </div>
  )
}
