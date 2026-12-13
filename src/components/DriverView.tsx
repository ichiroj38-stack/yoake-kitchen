import { useEffect, useState } from 'react'

import { dropStops, pickupStops, stopStatus, type Stop } from '../routes'
import { useApp } from '../store'
import { AppShell, embedded, useNow } from './AppShell'

/** Driver app (like a delivery courier app): night pickups from stores, morning drops to buyers. */
export function DriverView() {
  const engine = useApp((state) => state.engine)
  const now = useNow()
  const morning = now >= 1440 || engine.cookedApplied
  const [tab, setTab] = useState<'pickup' | 'drop'>(morning ? 'drop' : 'pickup')

  useEffect(() => {
    if (embedded || morning) setTab(morning ? 'drop' : 'pickup')
  }, [morning])

  const stops = (tab === 'pickup' ? pickupStops(engine) : dropStops(engine)).filter((stop) => stop.method === 'driver')
  const truck = tab === 'pickup' ? pickupStops(engine).filter((stop) => stop.method === 'truck') : []
  const current = stops.find((stop) => stopStatus(engine, stop, now) !== 'done')
  const doneCount = stops.filter((stop) => stopStatus(engine, stop, now) === 'done').length

  return (
    <AppShell
      role="driver"
      appName="Yoake Driver · Kenji (cold van)"
      tabs={[
        { id: 'pickup', label: 'Night pickups', icon: 'moon' },
        { id: 'drop', label: 'Morning drops', icon: 'sunrise' },
      ]}
      active={tab}
      onTab={(id) => setTab(id as 'pickup' | 'drop')}
    >
      <div className="mb-3 flex items-center justify-between text-sm">
        <p className="font-bold">{tab === 'pickup' ? 'Stores → Sakai hub kitchen' : 'Sakai hub kitchen → buyers'}</p>
        <p className="text-muted">
          {doneCount}/{stops.length} stops
        </p>
      </div>

      {stops.length === 0 ? (
        <p className="rounded-2xl bg-paper p-4 text-sm text-muted">
          {tab === 'pickup' ? 'No pickups yet. Stops appear as stores confirm tonight’s supply.' : 'No deliveries yet. Stops appear once orders are cooked.'}
        </p>
      ) : current ? (
        <CurrentStop key={current.id} stop={current} index={stops.indexOf(current)} total={stops.length} />
      ) : (
        <p className="rounded-2xl bg-[#06c167] p-4 text-center font-semibold text-white">
          {tab === 'pickup' ? 'All crates collected. Head to the hub kitchen dock.' : 'All deliveries done. Return the cold boxes to the hub.'}
        </p>
      )}

      <ol className="mt-4 space-y-2">
        {stops.map((stop, index) => {
          const status = stopStatus(engine, stop, now)
          return (
            <li key={stop.id} className={`flex items-center gap-3 rounded-2xl bg-paper p-3 text-sm ${stop === current ? 'ring-2 ring-ink' : ''}`}>
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  status === 'done' ? 'bg-[#06c167] text-white' : status === 'arrived' ? 'bg-gold' : 'bg-line'
                }`}
              >
                {status === 'done' ? '✓' : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{stop.place}</p>
                <p className="truncate text-[11px] text-muted">{stop.lines.join(' · ')}</p>
              </div>
              <span className="text-xs tabular-nums text-muted">{stop.window}</span>
            </li>
          )
        })}
      </ol>
      {truck.length > 0 && (
        <p className="mt-3 text-[11px] text-muted">
          Not on your route: {truck.map((stop) => stop.place).join(', ')} send{truck.length === 1 ? 's' : ''} crates on its own return truck.
        </p>
      )}
    </AppShell>
  )
}

function CurrentStop({ stop, index, total }: { stop: Stop; index: number; total: number }) {
  const engine = useApp((state) => state.engine)
  const markStop = useApp((state) => state.markStop)
  const now = useNow()
  const status = stopStatus(engine, stop, now)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pickup = stop.kind === 'pickup'

  return (
    <div className="rise overflow-hidden rounded-3xl bg-white shadow-md">
      <div className="relative h-24 bg-[linear-gradient(135deg,#dfe8dd_25%,#e9efe6_25%,#e9efe6_50%,#dfe8dd_50%,#dfe8dd_75%,#e9efe6_75%)] bg-[length:28px_28px]">
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-3xl">📍</span>
        <span className="absolute bottom-2 right-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold shadow">
          Stop {index + 1} of {total} · {stop.window}
        </span>
      </div>
      <div className="p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{pickup ? 'Collect from' : 'Deliver to'}</p>
        <p className="text-lg font-bold leading-tight">{stop.place}</p>
        <p className="text-sm text-muted">{stop.address}</p>
        <ul className="mt-3 space-y-1 rounded-2xl bg-cream p-3 text-sm">
          {stop.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
          <li className="text-xs text-muted">❄ {stop.chilled} chilled {stop.chilled === 1 ? 'box' : 'boxes'} · cold box now 4.6°C (must stay ≤10°C)</li>
        </ul>

        {status === 'upcoming' && (
          <button type="button" onClick={() => markStop(stop.id, 'arrived')} className="mt-4 min-h-12 w-full rounded-full bg-ink font-semibold text-white">
            I’ve arrived
          </button>
        )}
        {status === 'arrived' && (
          <form
            className="mt-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (code.trim() !== stop.code) {
                setError('Code does not match. Ask again.')
                return
              }
              markStop(stop.id, 'done')
            }}
          >
            <label className="block text-sm font-semibold">
              {pickup ? 'Ask the store for the handover code' : 'Ask the receiver for the delivery code'}
              <input
                inputMode="numeric"
                maxLength={4}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value)
                  setError(null)
                }}
                className="mt-1 w-full rounded-xl border border-line px-3 py-2.5 text-center font-display text-2xl tracking-[0.4em]"
                placeholder="····"
              />
            </label>
            <p className="mt-1 text-[11px] text-muted">
              {pickup ? 'Shown in the store app after it confirms supply.' : 'Shown in the buyer app under Orders.'} Demo code: {stop.code}
            </p>
            {error && <p className="mt-1 text-sm font-semibold text-persimmon">{error}</p>}
            <button type="submit" className="mt-3 min-h-12 w-full rounded-full bg-[#06c167] font-semibold text-white">
              {pickup ? 'Crates loaded' : 'Delivered'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
