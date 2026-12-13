import { useEffect, useState } from 'react'
import { BUYERS, GROUP_TITLE, RECIPES, recipeById } from '../data'
import { formatKg } from '../format'
import { pickupStops } from '../routes'
import { useApp } from '../store'
import type { EngineState, Group } from '../types'
import { AppShell, embedded, useDemoStep, useNow } from './AppShell'

/*
  Kitchen app, modelled on a restaurant's order-taking app: one stage at a time, big cards, one button per card.
  The night: Orders (17:00–22:00, nothing to do) → Receive crates (21:00–00:30) → Cook (00:30–04:30) → Pack (04:30–05:30).
  Progress is shared (driverLog), and also follows the clock so the demo moves on its own.
*/

export type KitchenStage = 'orders' | 'receive' | 'cook' | 'pack'

const STAGES: { id: KitchenStage; label: string; hours: string; from: number }[] = [
  { id: 'orders', label: 'Orders', hours: '17:00–22:00', from: 0 },
  { id: 'receive', label: 'Receive', hours: '21:00–00:30', from: 1320 },
  { id: 'cook', label: 'Cook', hours: '00:30–04:30', from: 1470 },
  { id: 'pack', label: 'Pack', hours: '04:30–05:30', from: 1710 },
]

const CAPACITY = 240
/* Simulated kitchen scale (demo). Amagasaki is short on purpose. */
const SCALE: Record<string, number> = { a: 0.99, b: 1.01, c: 0.98, d: 0.86, hub: 1 }
const TOLERANCE = 0.05

type Status = 'todo' | 'doing' | 'done'

function stageForTime(now: number): KitchenStage {
  return [...STAGES].reverse().find((stage) => now >= stage.from)?.id ?? 'orders'
}

function hhmm(minute: number) {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** What a kitchen worker tapped, or else where the clock says this job should be. */
function statusOf(engine: EngineState, id: string, now: number, start: number, length: number, ready: boolean): Status {
  const logged = engine.driverLog?.[id]
  if (logged === 'done') return 'done'
  if (logged === 'arrived') return 'doing'
  if (!ready) return 'todo'
  if (now >= start + length) return 'done'
  if (now >= start) return 'doing'
  return 'todo'
}

export function KitchenView() {
  const engine = useApp((state) => state.engine)
  const now = useNow()
  const byTime = stageForTime(now)
  const [stage, setStage] = useState<KitchenStage>(byTime)
  const demoStep = useDemoStep()

  // Move to the stage the clock is in; in the demo video, follow the script.
  useEffect(() => setStage(byTime), [byTime])
  useEffect(() => {
    if (embedded && demoStep?.role === 'kitchen' && demoStep.kitchenTab) setStage(demoStep.kitchenTab)
  }, [demoStep])

  const active = engine.orders.filter((order) => order.status !== 'cancelled')
  const totalMeals = active.reduce((sum, order) => sum + order.meals, 0)
  const counts: Record<KitchenStage, number> = {
    orders: active.length,
    receive: pickupStops(engine).length,
    cook: RECIPES.filter((recipe) => active.some((order) => order.recipeId === recipe.id)).length,
    pack: new Set(active.map((order) => order.buyerId)).size,
  }

  return (
    <AppShell
      role="kitchen"
      appName="Yoake Kitchen · Sakai hub"
      top={
        <div className="mt-3">
          <div className="grid grid-cols-4 gap-1 rounded-full bg-cream p-1">
            {STAGES.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setStage(row.id)}
                className={`relative rounded-full py-2 text-[13px] font-bold ${stage === row.id ? 'bg-black text-white' : 'text-ink'}`}
              >
                {row.label}
                {counts[row.id] > 0 && <span className="ml-1 text-[11px] font-semibold opacity-70">{counts[row.id]}</span>}
                {byTime === row.id && <span className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full bg-[#06c167]" />}
              </button>
            ))}
          </div>
          <p className="mt-2 flex justify-between text-[11px] text-muted">
            <span>
              <b className="text-ink">{totalMeals}</b>/{CAPACITY} meals tonight · 3 cooks
            </span>
            <span>{STAGES.find((row) => row.id === stage)?.hours}</span>
          </p>
        </div>
      }
    >
      {stage === 'orders' && <OrdersStage now={now} />}
      {stage === 'receive' && <ReceiveStage now={now} />}
      {stage === 'cook' && <CookStage now={now} />}
      {stage === 'pack' && <PackStage now={now} />}
    </AppShell>
  )
}

function Card({ children, highlight }: { children: React.ReactNode; highlight?: boolean }) {
  return <article className={`rise rounded-2xl bg-white p-4 shadow-sm ${highlight ? 'ring-2 ring-black' : 'border border-line'}`}>{children}</article>
}

function Pill({ tone, children }: { tone: 'green' | 'grey' | 'amber' | 'red' | 'black'; children: React.ReactNode }) {
  const cls = {
    green: 'bg-[#06c167] text-white',
    grey: 'bg-cream text-muted',
    amber: 'bg-gold text-black',
    red: 'bg-persimmon text-white',
    black: 'bg-black text-white',
  }[tone]
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${cls}`}>{children}</span>
}

function Primary({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="mt-3 min-h-12 w-full rounded-xl bg-black text-[15px] font-bold text-white disabled:bg-cream disabled:text-muted">
      {children}
    </button>
  )
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 rounded-2xl bg-cream px-4 py-3 text-[13px] leading-snug">{children}</p>
}

/* 1. Orders: nothing to do until 22:00; then the prep sheet and labels print. */
function OrdersStage({ now }: { now: number }) {
  const engine = useApp((state) => state.engine)
  const locked = engine.cutOffApplied
  const orders = [...engine.orders].reverse()
  const live = engine.orders.filter((order) => order.status !== 'cancelled')

  const totals = new Map<Group, number>()
  for (const order of live)
    for (const alloc of order.allocations) {
      const lot = engine.lots.find((row) => row.id === alloc.lotId)
      if (lot) totals.set(lot.group, (totals.get(lot.group) ?? 0) + alloc.grams)
    }

  return (
    <div className="space-y-3">
      {!locked ? (
        <Hint>
          <b>Nothing to do yet.</b> Orders come in by themselves until 22:00 ({Math.max(0, 1320 - Math.floor(now))} min left). Then the plan
          locks and the prep sheet prints.
        </Hint>
      ) : (
        live.length > 0 && (
          <div className="rise rounded-2xl border-2 border-black bg-white p-4">
            <div className="flex items-center justify-between">
              <p className="font-bold">Printed at 22:00</p>
              <Pill tone="green">✓ Payments captured</Pill>
            </div>
            <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-muted">Prep sheet · ingredients</p>
            <p className="mt-1 text-[13px] leading-snug">
              {[...totals.entries()].map(([group, grams]) => `${GROUP_TITLE[group]} ${formatKg(grams / 1000)} kg`).join(' · ')}
            </p>
            <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-muted">Labels · one per box</p>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {live.map((order) => {
                const recipe = recipeById(order.recipeId)
                return (
                  <div key={order.id} className="rounded-lg border border-dashed border-black/40 p-2 text-[11px] leading-snug">
                    <p className="font-bold">
                      {recipe?.shortName} × {order.meals}
                    </p>
                    <p className="truncate">{BUYERS.find((b) => b.id === order.buyerId)?.shortName}</p>
                    <p className="font-semibold text-persimmon">Allergens: {recipe?.allergens.length ? recipe.allergens.join(', ') : 'none'}</p>
                    <p className="text-muted">Eat by 14 Dec 12:00 · ≤10°C</p>
                  </div>
                )
              })}
            </div>
          </div>
        )
      )}

      {orders.length === 0 && <p className="py-8 text-center text-sm text-muted">No orders yet. They appear the moment a buyer checks out.</p>}
      {orders.map((order, index) => {
        const recipe = recipeById(order.recipeId)
        const buyer = BUYERS.find((b) => b.id === order.buyerId)
        return (
          <Card key={order.id} highlight={!locked && index === 0}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-bold">{buyer?.shortName}</p>
                <p className="text-[11px] text-muted">
                  #{order.id.slice(-4).toUpperCase()} · {order.fulfilment === 'pickup' ? 'collect at hub' : 'delivery 05:30–07:30'}
                </p>
              </div>
              {order.status === 'cancelled' ? (
                <Pill tone="red">Cancelled</Pill>
              ) : order.status === 'held' ? (
                <Pill tone="amber">Held until 22:00</Pill>
              ) : (
                <Pill tone="green">Confirmed</Pill>
              )}
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums">
              {order.meals} × {recipe?.shortName}
            </p>
          </Card>
        )
      })}
    </div>
  )
}

/* 2. Receive: weigh every store's crates as they arrive. */
function ReceiveStage({ now }: { now: number }) {
  const engine = useApp((state) => state.engine)
  const markStop = useApp((state) => state.markStop)
  const stops = pickupStops(engine)
  const firstOpen = stops.find((stop) => statusOf(engine, `recv-${stop.id}`, now, stop.start + 30, 0, true) !== 'done')

  return (
    <div className="space-y-3">
      <Hint>Weigh each store’s crates when they arrive. Stores are paid on the weighed kg, so over-stating never pays.</Hint>
      {stops.length === 0 && <p className="py-8 text-center text-sm text-muted">No stores have sent surplus yet.</p>}
      {stops.map((stop) => {
        const storeId = stop.id.replace('pick-', '')
        const lots = engine.lots.filter((lot) => lot.storeId === storeId)
        const declared = lots.reduce((sum, lot) => sum + (lot.confirmedKg ?? lot.preKg), 0)
        const weighed = Math.round(declared * (SCALE[storeId] ?? 1) * 10) / 10
        const diff = declared ? weighed / declared - 1 : 0
        const ok = Math.abs(diff) <= TOLERANCE
        const status = statusOf(engine, `recv-${stop.id}`, now, stop.start + 30, 0, true)
        return (
          <Card key={stop.id} highlight={stop === firstOpen}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold">{stop.place}</p>
                <p className="text-[11px] text-muted">
                  Arrives {hhmm(stop.start + 30)} · {stop.method === 'driver' ? 'pickup driver' : 'store’s own truck'}
                </p>
              </div>
              {status !== 'done' ? <Pill tone="grey">Expected</Pill> : ok ? <Pill tone="green">✓ Matches</Pill> : <Pill tone="red">⚠ {Math.round(diff * 100)}%</Pill>}
            </div>
            <p className="mt-2 text-[15px] tabular-nums">
              {stop.lines[0]} · store said <b>{formatKg(declared)} kg</b>
              {status === 'done' && (
                <>
                  {' '}
                  → weighed <b>{formatKg(weighed)} kg</b>
                </>
              )}
            </p>
            {status === 'done' && !ok && (
              <p className="mt-2 rounded-xl bg-persimmon/10 px-3 py-2 text-[12px] leading-snug">
                Flagged. Paid on {formatKg(weighed)} kg, and this store’s next 28 nights are offered more cautiously.
              </p>
            )}
            {status !== 'done' && <Primary onClick={() => markStop(`recv-${stop.id}`, 'done')}>Weigh crates</Primary>}
          </Card>
        )
      })}
    </div>
  )
}

/* 3. Cook: one card per dish, in batch order. */
function CookStage({ now }: { now: number }) {
  const engine = useApp((state) => state.engine)
  const markStop = useApp((state) => state.markStop)
  const locked = engine.cutOffApplied
  const live = engine.orders.filter((order) => order.status !== 'cancelled')
  const dishes = RECIPES.map((recipe) => ({
    recipe,
    meals: live.filter((o) => o.recipeId === recipe.id).reduce((s, o) => s + o.meals, 0),
  })).filter((row) => row.meals > 0)
  const firstOpen = dishes.find((row, index) => statusOf(engine, `cook-${row.recipe.id}`, now, 1470 + index * 60, 60, locked) !== 'done')

  return (
    <div className="space-y-3">
      {!locked && <Hint>The cooking list fixes at 22:00. Until then it is a preview.</Hint>}
      {dishes.length === 0 && <p className="py-8 text-center text-sm text-muted">Nothing to cook yet.</p>}
      {dishes.map((row, index) => {
        const start = 1470 + index * 60
        const status = statusOf(engine, `cook-${row.recipe.id}`, now, start, 60, locked)
        return (
          <Card key={row.recipe.id} highlight={row === firstOpen && locked}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                  Batch {index + 1} · {hhmm(start)}
                </p>
                <p className="text-xl font-bold leading-tight">{row.recipe.name}</p>
              </div>
              <p className="text-3xl font-bold tabular-nums">×{row.meals}</p>
            </div>
            <p className="mt-2 text-[13px] text-muted">
              {row.recipe.needs.map((need) => `${GROUP_TITLE[need.group]} ${formatKg((need.grams * row.meals) / 1000)} kg`).join(' · ')}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {status === 'done' ? (
                <Pill tone="green">✓ Cooked · chilled ≤10°C</Pill>
              ) : status === 'doing' ? (
                <Pill tone="amber">Cooking</Pill>
              ) : (
                <Pill tone="grey">Up next</Pill>
              )}
              {row.recipe.allergens.length > 0 && (
                <span className="text-[11px] font-semibold text-persimmon">Allergens: {row.recipe.allergens.join(', ')}</span>
              )}
            </div>
            <details className="mt-2 text-[13px]">
              <summary className="cursor-pointer font-semibold">Recipe steps</summary>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                {row.recipe.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </details>
            {status === 'todo' && (
              <Primary disabled={!locked} onClick={() => markStop(`cook-${row.recipe.id}`, 'arrived')}>
                Start cooking
              </Primary>
            )}
            {status === 'doing' && <Primary onClick={() => markStop(`cook-${row.recipe.id}`, 'done')}>Done · move to chiller</Primary>}
          </Card>
        )
      })}
    </div>
  )
}

/* 4. Pack: one box per buyer, labelled, then handed to the van. */
function PackStage({ now }: { now: number }) {
  const engine = useApp((state) => state.engine)
  const markStop = useApp((state) => state.markStop)
  const ready = engine.cookedApplied || now >= 1710
  const live = engine.orders.filter((order) => order.status !== 'cancelled')
  const buyers = BUYERS.filter((buyer) => live.some((order) => order.buyerId === buyer.id))
  const firstOpen = buyers.find((buyer, index) => statusOf(engine, `pack-${buyer.id}`, now, 1710 + index * 15, 45, ready) !== 'done')

  return (
    <div className="space-y-3">
      {!ready && <Hint>Packing starts once the last batch is chilled (about 04:30).</Hint>}
      {buyers.length === 0 && <p className="py-8 text-center text-sm text-muted">Nothing to pack yet.</p>}
      {buyers.map((buyer, index) => {
        const mine = live.filter((order) => order.buyerId === buyer.id)
        const status = statusOf(engine, `pack-${buyer.id}`, now, 1710 + index * 15, 45, ready)
        const pickup = mine.every((order) => order.fulfilment === 'pickup')
        const allergens = [...new Set(mine.flatMap((order) => recipeById(order.recipeId)?.allergens ?? []))]
        return (
          <Card key={buyer.id} highlight={buyer === firstOpen && ready}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-bold">{buyer.shortName}</p>
                <p className="truncate text-[11px] text-muted">{pickup ? 'Collects at the hub dock from 07:00' : buyer.dropAddress}</p>
              </div>
              {engine.deliveredApplied ? (
                <Pill tone="green">✓ Delivered</Pill>
              ) : status === 'done' ? (
                <Pill tone="black">In the van</Pill>
              ) : status === 'doing' ? (
                <Pill tone="amber">Packed</Pill>
              ) : (
                <Pill tone="grey">To pack</Pill>
              )}
            </div>
            <ul className="mt-2 space-y-0.5 text-[15px] font-semibold">
              {mine.map((order) => (
                <li key={order.id}>
                  {order.meals} × {recipeById(order.recipeId)?.shortName}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[11px] text-muted">
              Label: eat by 14 Dec 12:00 · keep ≤10°C · allergens {allergens.length ? allergens.join(', ') : 'none'}
            </p>
            {status === 'todo' && (
              <Primary disabled={!ready} onClick={() => markStop(`pack-${buyer.id}`, 'arrived')}>
                Mark packed
              </Primary>
            )}
            {status === 'doing' && <Primary onClick={() => markStop(`pack-${buyer.id}`, 'done')}>{pickup ? 'Moved to dock' : 'Handed to van'}</Primary>}
          </Card>
        )
      })}
    </div>
  )
}
