import { useEffect, useState } from 'react'
import {
  GROUP_NOUN,
  GROUP_TITLE,
  GROUPS,
  INCINERATION_YEN_PER_KG,
  STORES,
  templateEntries,
} from '../data'
import { canRegister, forecastCopy, sellableGrams, storeRegisteredKg } from '../engine'
import { formatDate, formatKg, formatYen } from '../format'
import { useApp } from '../store'
import type { Group, SurplusLot } from '../types'

export function StoreView() {
  const engine = useApp((state) => state.engine)
  const storeId = useApp((state) => state.selectedStoreId)
  const setSelectedStore = useApp((state) => state.setSelectedStore)
  const demoRunning = useApp((state) => state.demoRunning)
  const kg = storeRegisteredKg(engine, storeId)
  const fee = Math.round(kg * INCINERATION_YEN_PER_KG)
  const store = STORES.find((item) => item.id === storeId)

  useEffect(() => {
    if (!engine.banner?.includes('Reallocated')) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById('lot-b-cabbage')?.scrollIntoView({
      block: 'center',
      behavior: reduce ? 'auto' : 'smooth',
    })
  }, [engine.banner])

  const rows = [...GROUPS].sort((a, b) => {
    if (engine.clock !== '21:00') return 0
    const reserved = (group: Group) =>
      engine.lots.find((lot) => lot.storeId === storeId && lot.group === group)?.reservedG ?? 0
    return reserved(b) - reserved(a)
  })

  return (
    <section className="mx-auto max-w-lg">
      <div className="mb-4">
        <p className="text-sm font-semibold uppercase tracking-wide text-matcha">Store</p>
        <h2 className="font-display text-3xl leading-tight">Tonight's surplus</h2>
        <p className="mt-1 text-sm text-muted">Staff time today: ~3 min</p>
      </div>
      <label className="mb-4 block text-sm font-semibold">
        Store
        <select
          className="mt-1 w-full rounded-2xl border border-line bg-paper px-3 py-3 text-base"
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
      {store?.isHub && <p className="mb-3 text-sm text-muted">This hub cooks the orders and can also supply surplus.</p>}
      {engine.banner && (
        <p data-testid="banner" className="mb-4 rounded-2xl bg-night px-4 py-3 text-sm leading-relaxed text-cream" aria-live="polite">
          {engine.banner}
        </p>
      )}
      <div className="space-y-3">
        {rows.map((group) => (
          <GroupRow key={`${storeId}-${group}`} storeId={storeId} group={group} />
        ))}
      </div>
      <footer className="mt-5 rounded-3xl bg-paper px-4 py-4 shadow-sm">
        <p className="text-sm text-muted">Registered today</p>
        <p className="font-display text-3xl">{formatKg(kg)} kg</p>
        <p className="mt-1 text-sm">{formatYen(fee)} incineration fee avoided</p>
      </footer>
    </section>
  )
}

function GroupRow({ storeId, group }: { storeId: string; group: Group }) {
  const engine = useApp((state) => state.engine)
  const demoRunning = useApp((state) => state.demoRunning)
  const registerLot = useApp((state) => state.registerLot)
  const confirmKg = useApp((state) => state.confirmKg)
  const template = templateEntries(storeId).find((entry) => entry.group === group)
  const lot = engine.lots.find((item) => item.storeId === storeId && item.group === group)
  const [name, setName] = useState(template?.itemName ?? '')
  const [kg, setKg] = useState(String(template?.preKg ?? ''))
  const [expiry, setExpiry] = useState(template?.expiry ?? '2026-12-16')
  const [actual, setActual] = useState(String(lot?.preKg ?? template?.preKg ?? ''))
  const [error, setError] = useState<string | null>(null)
  if (!template) return null

  const open = canRegister(engine)
  const confirming = engine.clock === '21:00' && !engine.cutOffApplied && lot && lot.confirmedKg == null

  return (
    <article id={`lot-${storeId}-${group}`} className="rounded-3xl border border-line bg-paper p-4 shadow-sm">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-2xl">{GROUP_TITLE[group]}</h3>
        {lot && <span className="text-sm text-matcha">{formatKg(lot.preKg)} kg listed</span>}
      </div>
      {lot ? (
        <Registered
          lot={lot}
          confirming={Boolean(confirming)}
          actual={actual}
          setActual={setActual}
          disabled={demoRunning}
          onConfirm={() => {
            setError(confirmKg(lot.id, Number(actual)))
          }}
        />
      ) : open ? (
        <form
          noValidate
          className="mt-3 space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            const message = registerLot({
              storeId,
              group,
              itemName: name,
              preKg: Number(kg),
              expiry,
            })
            setError(message)
          }}
        >
          <input
            className="w-full rounded-2xl border border-line px-3 py-3 text-base"
            value={name}
            disabled={demoRunning}
            onChange={(event) => setName(event.target.value)}
            aria-label={`${GROUP_TITLE[group]} item name`}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              className="rounded-2xl border border-line px-3 py-3 text-base"
              inputMode="decimal"
              type="number"
              min="0.1"
              step="0.1"
              value={kg}
              disabled={demoRunning}
              onChange={(event) => setKg(event.target.value)}
              aria-label={`${GROUP_NOUN[group]} kilograms`}
            />
            <input
              className="rounded-2xl border border-line px-3 py-3 text-base"
              type="date"
              min="2026-12-14"
              value={expiry}
              disabled={demoRunning}
              onChange={(event) => setExpiry(event.target.value)}
              aria-label={`${GROUP_TITLE[group]} use-by date`}
            />
          </div>
          <button
            type="submit"
            disabled={demoRunning}
            className="min-h-12 w-full rounded-full bg-persimmon text-base font-semibold text-white"
          >
            Pre-register
          </button>
        </form>
      ) : (
        <p className="mt-2 text-sm text-muted">Pre-register is closed at this time.</p>
      )}
      <p className="mt-3 text-sm leading-relaxed text-muted">{forecastCopy(engine, storeId, group)}</p>
      {error && <p className="mt-2 text-sm font-semibold text-persimmon">{error}</p>}
    </article>
  )
}

function Registered({
  lot,
  confirming,
  actual,
  setActual,
  disabled,
  onConfirm,
}: {
  lot: SurplusLot
  confirming: boolean
  actual: string
  setActual: (value: string) => void
  disabled: boolean
  onConfirm: () => void
}) {
  const engine = useApp((state) => state.engine)
  return (
    <div className="mt-2 text-sm">
      <p>{lot.itemName}</p>
      <p className="text-muted">Use-by {formatDate(lot.expiry)}</p>
      <p className="mt-1">Sellable tonight: {formatKg(sellableGrams(lot, engine.history) / 1000)} kg</p>
      {lot.reservedG > 0 && <p>{formatKg(lot.reservedG / 1000)} kg promised to orders</p>}
      {lot.confirmedKg != null && <p className="font-semibold text-matcha">Confirmed {formatKg(lot.confirmedKg)} kg</p>}
      {confirming && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            onConfirm()
          }}
        >
          <input
            className="min-w-0 flex-1 rounded-2xl border border-line px-3 py-3 text-base"
            type="number"
            min="0"
            step="0.1"
            value={actual}
            disabled={disabled}
            onChange={(event) => setActual(event.target.value)}
            aria-label={`Confirm actual kg of ${lot.itemName}`}
          />
          <button type="submit" disabled={disabled} className="min-h-12 rounded-full bg-night px-4 text-sm font-semibold text-cream">
            Confirm actual kg
          </button>
        </form>
      )}
    </div>
  )
}
