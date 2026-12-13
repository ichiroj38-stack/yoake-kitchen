import { useEffect, useMemo, useState } from 'react'
import {
  CATALOG,
  CATEGORIES,
  COOKING_DATE,
  INCINERATION_YEN_PER_KG,
  STORES,
  catalogFor,
  expiryFor,
  templateEntries,
  type CatalogItem,
  type Category,
} from '../data'
import { canRegister, forecastCopy, sellableGrams, storeRegisteredKg } from '../engine'
import { formatDate, formatKg, formatYen } from '../format'
import { useApp } from '../store'
import { AppShell, embedded } from './AppShell'
import type { Group, RegisterInput, SurplusLot } from '../types'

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
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [open, setOpen] = useState<Group | null>(null)
  const [draft, setDraft] = useState<DraftLine[]>([])
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    setDraft([])
    setOpen(null)
    setMessage(null)
  }, [storeId])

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
  const items = CATALOG.filter((item) => category === 'all' || item.category === category)

  function submit() {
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
    const error = registerMany(entries)
    if (error) {
      setMessage({ ok: false, text: error })
      return
    }
    setMessage({ ok: true, text: `Sent ${entries.length} ${entries.length === 1 ? 'item' : 'items'} · ${formatKg(draftKg)} kg. Buyers see it now.` })
    setDraft([])
    setOpen(null)
  }

  const storeSelect = (
    <select
      className="mt-2 w-full rounded-xl border-0 bg-white/15 px-3 py-2 text-sm font-semibold text-white"
      value={storeId}
      disabled={demoRunning}
      onChange={(event) => setSelectedStore(event.target.value)}
    >
      {STORES.map((item) => (
        <option key={item.id} value={item.id} className="text-ink">
          {item.name}
        </option>
      ))}
    </select>
  )

  return (
    <AppShell
      role="store"
      appName="Yoake for Stores"
      top={storeSelect}
      tabs={[
        { id: 'add', label: 'Add surplus', icon: '＋' },
        { id: 'sent', label: 'Sent tonight', icon: '📦', badge: lots.length },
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
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl">What is left?</h2>
                  <div className="flex gap-1">
                    {[{ id: 'all' as const, label: 'All' }, ...CATEGORIES].map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${category === c.id ? 'bg-night text-cream' : 'bg-paper'}`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {items.map((item) => {
                    const inDraft = draft.filter((line) => line.group === item.group).reduce((sum, line) => sum + line.kg, 0)
                    const listed = lots.some((lot) => lot.group === item.group)
                    return (
                      <button
                        key={item.group}
                        type="button"
                        disabled={demoRunning}
                        data-testid={`tile-${item.group}`}
                        onClick={() => setOpen(open === item.group ? null : item.group)}
                        className={`relative flex flex-col items-center rounded-2xl border-2 px-1 pb-1.5 pt-2 ${open === item.group ? 'border-persimmon' : 'border-transparent'}`}
                        style={{ background: item.tint }}
                      >
                        <span className="text-3xl leading-none" aria-hidden>
                          {item.icon}
                        </span>
                        <span className="mt-1 text-[11px] font-semibold leading-tight">{item.name}</span>
                        {inDraft > 0 ? (
                          <span className="absolute -right-1 -top-1 rounded-full bg-persimmon px-1.5 text-[10px] font-semibold text-white">{formatKg(inDraft)}kg</span>
                        ) : listed ? (
                          <span className="absolute -right-1 -top-1 rounded-full bg-matcha px-1.5 text-[10px] font-semibold text-white">✓</span>
                        ) : null}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-2 text-[11px] text-muted">Same item list and codes at every store, so stock adds up across stores.</p>
              </div>

              {open && (
                <ItemEditor
                  key={`${storeId}-${open}`}
                  item={catalogFor(open)}
                  storeId={storeId}
                  onAdd={(line) => {
                    setDraft((current) => [...current.filter((row) => row.key !== line.key), line])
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
                    onClick={() => setDraft(fromTemplate(storeId))}
                    className="mt-2 w-full rounded-full bg-cream py-2 text-sm font-semibold"
                  >
                    Use my usual amounts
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
                              {item.icon}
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
                  onClick={submit}
                  className="mt-2 min-h-12 w-full rounded-full bg-persimmon font-semibold text-white disabled:opacity-40"
                >
                  Send {draft.length || ''} {draft.length === 1 ? 'item' : 'items'} · {formatKg(draftKg)} kg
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

      {tab === 'sent' && (
        <div className="space-y-3">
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
  const [variety, setVariety] = useState(item.varieties[0])
  const [unitId, setUnitId] = useState(item.units[1]?.id ?? 'kg')
  const [qty, setQty] = useState(1)
  const [expiry, setExpiry] = useState(COOKING_DATE)
  const [expirySource, setExpirySource] = useState<'label' | 'manual'>('manual')
  const [scanning, setScanning] = useState(false)
  const [photo, setPhoto] = useState<string | undefined>()
  const [photoError, setPhotoError] = useState<string | null>(null)
  const unit = item.units.find((u) => u.id === unitId) ?? item.units[0]
  const step = unit.id === 'kg' ? 0.5 : 1
  const kg = useMemo(() => Math.round(qty * unit.kg * 100) / 100, [qty, unit])
  const quick = unit.id === 'kg' ? [1, 2, 5, 10] : [1, 3, 5, 10]

  return (
    <div className="rise rounded-2xl border border-line bg-paper p-3">
      <div className="flex items-center gap-3">
        <span className="grid h-14 w-14 place-items-center rounded-2xl text-3xl" style={{ background: item.tint }}>
          {item.icon}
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
            className={`rounded-full px-3 py-1.5 text-sm ${variety.code === v.code ? 'bg-night text-cream' : 'bg-paper'}`}
          >
            {v.name}
          </button>
        ))}
      </div>

      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">How much</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {item.units.map((u) => (
          <button
            key={u.id}
            type="button"
            onClick={() => {
              setUnitId(u.id)
              setQty(u.id === 'kg' ? Math.max(0.5, Math.round(kg * 2) / 2) : Math.max(1, Math.round(kg / u.kg)))
            }}
            className={`rounded-full px-3 py-1.5 text-sm ${unitId === u.id ? 'bg-matcha text-white' : 'bg-paper'}`}
          >
            {u.label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="h-11 w-11 rounded-full bg-paper text-xl" onClick={() => setQty((q) => Math.max(step, Math.round((q - step) * 10) / 10))}>
          −
        </button>
        <input
          className="h-11 w-20 rounded-xl border border-line bg-paper text-center text-lg font-semibold"
          type="number"
          inputMode="decimal"
          min={step}
          step={step}
          value={qty}
          aria-label={`${item.name} amount in ${unit.label}`}
          onChange={(event) => setQty(Math.max(0, Number(event.target.value)))}
        />
        <button type="button" className="h-11 w-11 rounded-full bg-paper text-xl" onClick={() => setQty((q) => Math.round((q + step) * 10) / 10)}>
          +
        </button>
        {quick.map((n) => (
          <button key={n} type="button" onClick={() => setQty(n)} className="h-9 rounded-full bg-paper px-3 text-sm">
            {n}
          </button>
        ))}
        <span className="ml-auto text-sm text-muted">
          = <b className="text-lg text-ink tabular-nums">{formatKg(kg)} kg</b>
        </span>
      </div>

      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Use by</p>
      <button
        type="button"
        onClick={() => {
          setScanning(true)
          setTimeout(() => {
            setExpiry(expiryFor(storeId, item.group))
            setExpirySource('label')
            setScanning(false)
          }, 700)
        }}
        className="mt-1 flex w-full items-center justify-between rounded-xl bg-night px-3 py-2.5 text-sm font-semibold text-cream"
      >
        <span>{scanning ? 'Reading the label…' : expirySource === 'label' ? `✓ Label read: use by ${formatDate(expiry)}` : 'Scan the shelf label barcode'}</span>
        <span aria-hidden>▦</span>
      </button>
      <p className="mt-1 text-[11px] text-muted">The date comes from the store's own label data, not from typing. Or pick by hand:</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {EXPIRY_CHOICES.map((choice) => (
          <button
            key={choice.iso}
            type="button"
            onClick={() => {
              setExpiry(choice.iso)
              setExpirySource('manual')
            }}
            className={`rounded-full px-3 py-1.5 text-sm ${expiry === choice.iso ? 'bg-night text-cream' : 'bg-paper'}`}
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
  const [actual, setActual] = useState(String(lot.preKg))
  const [error, setError] = useState<string | null>(null)
  const item = catalogFor(lot.group)
  const confirming = engine.clock === '21:00' && !engine.cutOffApplied && lot.confirmedKg == null

  return (
    <article id={`lot-${lot.storeId}-${lot.group}`} className="rounded-3xl border border-line bg-paper p-4 shadow-sm">
      <div className="flex items-center gap-3">
        {lot.photo ? (
          <img src={lot.photo} alt="" className="h-12 w-12 rounded-xl object-cover" />
        ) : (
          <span className="grid h-12 w-12 place-items-center rounded-xl text-2xl" style={{ background: item.tint }}>
            {item.icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{lot.itemName}</p>
          <p className="text-xs text-muted">
            {lot.sku ?? item.code} · use by {formatDate(lot.expiry)}{' '}
            {lot.expirySource === 'manual' ? (
              <span className="text-persimmon">· typed, kitchen will check</span>
            ) : (
              <span className="text-matcha">· from label ✓</span>
            )}
          </p>
        </div>
        <p className="font-display text-xl">{formatKg(lot.preKg)} kg</p>
      </div>
      <p className="mt-2 text-sm">Sellable tonight: {formatKg(sellableGrams(lot, engine.history) / 1000)} kg</p>
      {lot.reservedG > 0 && <p className="text-sm">{formatKg(lot.reservedG / 1000)} kg promised to orders</p>}
      {lot.confirmedKg != null && <p className="text-sm font-semibold text-matcha">Confirmed {formatKg(lot.confirmedKg)} kg</p>}
      {confirming && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            setError(confirmKg(lot.id, Number(actual)))
          }}
        >
          <input
            className="min-w-0 flex-1 rounded-2xl border border-line px-3 py-2.5 text-base"
            type="number"
            min="0"
            step="0.1"
            value={actual}
            disabled={demoRunning}
            onChange={(event) => setActual(event.target.value)}
            aria-label={`Confirm actual kg of ${lot.itemName}`}
          />
          <button type="submit" disabled={demoRunning} className="rounded-full bg-night px-4 text-sm font-semibold text-cream">
            Confirm kg
          </button>
        </form>
      )}
      <p className="mt-2 text-xs leading-relaxed text-muted">{forecastCopy(engine, lot.storeId, lot.group)}</p>
      {error && <p className="mt-1 text-sm font-semibold text-persimmon">{error}</p>}
    </article>
  )
}
