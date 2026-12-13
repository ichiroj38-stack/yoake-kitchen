import { useEffect, useMemo, useState } from 'react'
import {
  CATALOG,
  CATEGORIES,
  COOKING_DATE,
  INCINERATION_YEN_PER_KG,
  PICKUP_DATES,
  PICKUP_SLOTS,
  STORES,
  TODAY,
  catalogFor,
  templateEntries,
  type CatalogItem,
  type Category,
} from '../data'
import { canRegister, forecastCopy, sellableGrams, storeRegisteredKg } from '../engine'
import { formatDate, formatKg, formatYen } from '../format'
import { useApp } from '../store'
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
  const scheduled = useApp((state) => state.scheduled)
  const schedule = useApp((state) => state.schedule)
  const store = STORES.find((item) => item.id === storeId)

  const [date, setDate] = useState(TODAY)
  const [slot, setSlot] = useState(PICKUP_SLOTS[0])
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [open, setOpen] = useState<Group | null>(null)
  const [draft, setDraft] = useState<DraftLine[]>([])
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    setDraft([])
    setOpen(null)
    setMessage(null)
  }, [storeId])

  useEffect(() => {
    if (!engine.banner?.includes('Reallocated')) return
    document.getElementById('lot-b-cabbage')?.scrollIntoView({ block: 'center' })
  }, [engine.banner])

  const lots = engine.lots.filter((lot) => lot.storeId === storeId)
  const registeredKg = storeRegisteredKg(engine, storeId)
  const draftKg = draft.reduce((sum, line) => sum + line.kg, 0)
  const isTonight = date === TODAY
  const registerOpen = !isTonight || canRegister(engine)
  const items = CATALOG.filter((item) => category === 'all' || item.category === category)
  const myScheduled = scheduled.filter((row) => row.storeId === storeId)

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
      })
    }
    const entries = [...merged.values()]
    if (!isTonight) {
      schedule(entries.map((entry) => ({ ...entry, date, slot })))
      setMessage({ ok: true, text: `Scheduled ${entries.length} items for ${formatDate(date)}, pickup ${slot}.` })
      setDraft([])
      return
    }
    const error = registerMany(entries)
    if (error) {
      setMessage({ ok: false, text: error })
      return
    }
    setMessage({ ok: true, text: `Sent ${entries.length} ${entries.length === 1 ? 'item' : 'items'} · ${formatKg(draftKg)} kg. Buyers can see them now.` })
    setDraft([])
    setOpen(null)
  }

  return (
    <section className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-matcha">Store</p>
          <h2 className="font-display text-3xl leading-tight">Register surplus</h2>
          <p className="mt-1 text-sm text-muted">Tap what is left, set the amount, send. About 3 minutes.</p>
        </div>
        <label className="text-sm font-semibold">
          Store
          <select
            className="mt-1 block w-64 rounded-2xl border border-line bg-paper px-3 py-2.5 text-base"
            value={storeId}
            disabled={demoRunning}
            onChange={(event) => setSelectedStore(event.target.value)}
          >
            {STORES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {store?.isHub && <p className="mt-2 text-sm text-muted">This hub cooks the orders and can also supply surplus.</p>}
      {engine.banner && (
        <p data-testid="banner" className="mt-4 rounded-2xl bg-night px-4 py-3 text-sm leading-relaxed text-cream" aria-live="polite">
          {engine.banner}
        </p>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          {/* Step 1: when */}
          <div className="rounded-3xl bg-paper p-4 shadow-sm">
            <StepTitle n={1} text="Pickup date and time" />
            <div className="mt-3 flex flex-wrap gap-2">
              {PICKUP_DATES.map((d) => (
                <button
                  key={d.iso}
                  type="button"
                  disabled={demoRunning}
                  onClick={() => setDate(d.iso)}
                  className={`rounded-2xl border px-4 py-2 text-left ${date === d.iso ? 'border-night bg-night text-cream' : 'border-line bg-cream'}`}
                >
                  <span className="block text-sm font-semibold">{d.label}</span>
                  <span className="block text-xs opacity-75">{d.sub}</span>
                </button>
              ))}
              <span className="mx-1 hidden w-px bg-line sm:block" />
              {PICKUP_SLOTS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={demoRunning}
                  onClick={() => setSlot(s)}
                  className={`rounded-2xl border px-4 py-2 text-sm font-semibold ${slot === s ? 'border-matcha bg-matcha text-white' : 'border-line bg-cream'}`}
                >
                  {s}
                </button>
              ))}
            </div>
            {!isTonight && (
              <p className="mt-2 text-xs text-muted">Future dates are saved as a plan and go live on the day at 16:00.</p>
            )}
          </div>

          {/* Step 2: what */}
          <div className="rounded-3xl bg-paper p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StepTitle n={2} text="What is left" />
              <div className="flex gap-1">
                {[{ id: 'all' as const, label: 'All' }, ...CATEGORIES].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${category === c.id ? 'bg-night text-cream' : 'bg-cream'}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-1 text-xs text-muted">
              Every store uses the same item list and codes, so kitchens can add up stock across stores.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {items.map((item) => {
                const inDraft = draft.filter((line) => line.group === item.group).reduce((sum, line) => sum + line.kg, 0)
                const listed = lots.find((lot) => lot.group === item.group)
                return (
                  <button
                    key={item.group}
                    type="button"
                    disabled={demoRunning || !registerOpen}
                    data-testid={`tile-${item.group}`}
                    onClick={() => setOpen(open === item.group ? null : item.group)}
                    className={`relative flex flex-col items-center rounded-2xl border-2 px-2 pb-2 pt-3 transition ${
                      open === item.group ? 'border-persimmon' : 'border-transparent'
                    } disabled:opacity-50`}
                    style={{ background: item.tint }}
                  >
                    <span className="text-4xl leading-none" aria-hidden>
                      {item.icon}
                    </span>
                    <span className="mt-1 text-sm font-semibold">{item.name}</span>
                    <span className="text-[10px] tracking-wide text-ink/60">{item.code}</span>
                    {inDraft > 0 && (
                      <span className="absolute right-1 top-1 rounded-full bg-persimmon px-1.5 text-[11px] font-semibold text-white">
                        {formatKg(inDraft)} kg
                      </span>
                    )}
                    {!inDraft && listed && isTonight && (
                      <span className="absolute right-1 top-1 rounded-full bg-matcha px-1.5 text-[11px] font-semibold text-white">
                        sent
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            {!registerOpen && <p className="mt-3 text-sm text-muted">Pre-register for tonight closed at 21:00. Confirm actual kg below.</p>}
            {open && registerOpen && (
              <ItemEditor
                key={`${storeId}-${open}`}
                item={catalogFor(open)}
                onAdd={(line) => {
                  setDraft((current) => [...current.filter((row) => row.key !== line.key), line])
                  setOpen(null)
                  setMessage(null)
                }}
              />
            )}
          </div>
        </div>

        {/* Step 3: check and send */}
        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-3xl bg-paper p-4 shadow-sm">
            <StepTitle n={3} text="Check and send" />
            <p className="mt-1 text-xs text-muted">
              {isTonight ? 'Tonight' : formatDate(date)} · pickup {slot}
            </p>
            {draft.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-dashed border-line p-3 text-sm text-muted">
                Nothing in the list yet. Tap an item on the left.
                {registerOpen && (
                  <button
                    type="button"
                    disabled={demoRunning}
                    onClick={() => setDraft(fromTemplate(storeId))}
                    className="mt-2 block w-full rounded-full bg-cream py-2 text-sm font-semibold text-ink"
                  >
                    Start from my usual amounts
                  </button>
                )}
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {draft.map((line) => {
                  const item = catalogFor(line.group)
                  return (
                    <li key={line.key} className="flex items-center gap-2 py-2">
                      {line.photo ? (
                        <img src={line.photo} alt="" className="h-9 w-9 rounded-lg object-cover" />
                      ) : (
                        <span className="grid h-9 w-9 place-items-center rounded-lg text-xl" style={{ background: item.tint }}>
                          {item.icon}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {item.name} · {line.varietyName}
                        </p>
                        <p className="text-[11px] text-muted">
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
              disabled={demoRunning || draft.length === 0 || !registerOpen}
              onClick={submit}
              className="mt-3 min-h-12 w-full rounded-full bg-persimmon font-semibold text-white disabled:opacity-40"
            >
              {isTonight ? 'Send' : 'Schedule'} {draft.length || ''} {draft.length === 1 ? 'item' : 'items'} · {formatKg(draftKg)} kg
            </button>
            {message && (
              <p className={`mt-2 text-sm font-semibold ${message.ok ? 'text-matcha' : 'text-persimmon'}`}>{message.text}</p>
            )}
          </div>

          <div className="rounded-3xl bg-night p-4 text-cream">
            <p className="text-xs uppercase tracking-wide text-cream/70">Sent tonight</p>
            <p className="font-display text-3xl">{formatKg(registeredKg)} kg</p>
            <p className="text-sm text-cream/80">{formatYen(registeredKg * INCINERATION_YEN_PER_KG)} incineration fee avoided</p>
          </div>

          {myScheduled.length > 0 && (
            <div className="rounded-3xl bg-paper p-4 text-sm shadow-sm">
              <p className="font-semibold">Planned</p>
              <ul className="mt-1 space-y-1 text-muted">
                {myScheduled.map((row, index) => (
                  <li key={index}>
                    {formatDate(row.date)} {row.slot} · {row.itemName} {formatKg(row.preKg)} kg
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {lots.length > 0 && (
        <div className="mt-6">
          <h3 className="font-display text-2xl">Registered tonight</h3>
          <p className="text-sm text-muted">At 21:00 closing, weigh what is really left and confirm it.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {lots.map((lot) => (
              <LotCard key={lot.id} lot={lot} />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function StepTitle({ n, text }: { n: number; text: string }) {
  return (
    <h3 className="text-base font-semibold">
      <span className="mr-2 text-muted">{n}.</span>
      {text}
    </h3>
  )
}

function ItemEditor({ item, onAdd }: { item: CatalogItem; onAdd: (line: DraftLine) => void }) {
  const [variety, setVariety] = useState(item.varieties[0])
  const [unitId, setUnitId] = useState(item.units[1]?.id ?? 'kg')
  const [qty, setQty] = useState(1)
  const [expiry, setExpiry] = useState(COOKING_DATE)
  const [photo, setPhoto] = useState<string | undefined>()
  const [photoError, setPhotoError] = useState<string | null>(null)
  const unit = item.units.find((u) => u.id === unitId) ?? item.units[0]
  const step = unit.id === 'kg' ? 0.5 : 1
  const kg = useMemo(() => Math.round(qty * unit.kg * 100) / 100, [qty, unit])
  const quick = unit.id === 'kg' ? [1, 2, 5, 10] : [1, 3, 5, 10]

  return (
    <div className="rise mt-4 rounded-2xl border border-line bg-cream/60 p-4">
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
      <div className="mt-1 flex flex-wrap gap-2">
        {EXPIRY_CHOICES.map((choice) => (
          <button
            key={choice.iso}
            type="button"
            onClick={() => setExpiry(choice.iso)}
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
            {lot.sku ?? item.code} · use by {formatDate(lot.expiry)}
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
