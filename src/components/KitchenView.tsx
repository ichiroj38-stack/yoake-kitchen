import { useState } from 'react'
import { Icon } from './Icon'
import { BUYERS, GROUP_TITLE, RECIPES, STORES, catalogFor, recipeById, storeById } from '../data'
import { dropStops, pickupStops, stopStatus } from '../routes'
import { impactStats } from '../engine'
import { formatGrams, formatKg } from '../format'
import { useApp } from '../store'
import type { Group } from '../types'
import { useEffect } from 'react'
import { AppShell, embedded, useDemoStep, useNow } from './AppShell'

/** Kitchen app: watches orders come in, then turns them into a pick list and cooking plan. */
export function KitchenView() {
  const engine = useApp((state) => state.engine)
  const now = useNow()
  const [tab, setTab] = useState<'plan' | 'prep' | 'checkin' | 'dispatch'>('plan')
  const demoStep = useDemoStep()
  useEffect(() => {
    if (embedded && demoStep?.role === 'kitchen' && demoStep.kitchenTab) setTab(demoStep.kitchenTab)
    else if (embedded && demoStep && demoStep.role !== 'kitchen' && !engine.cutOffApplied) setTab('plan')
  }, [demoStep])
  const active = engine.orders.filter((order) => order.status !== 'cancelled')
  const locked = engine.cutOffApplied
  const totalMeals = active.reduce((sum, order) => sum + order.meals, 0)
  const recycler = impactStats(engine).recyclerKg

  const byRecipe = RECIPES.map((recipe) => {
    const orders = active.filter((order) => order.recipeId === recipe.id)
    return { recipe, meals: orders.reduce((sum, order) => sum + order.meals, 0), orders }
  }).filter((row) => row.meals > 0)

  const picks = new Map<string, { group: Group; storeId: string; grams: number }>()
  for (const order of active) {
    for (const alloc of order.allocations) {
      const lot = engine.lots.find((row) => row.id === alloc.lotId)
      if (!lot || alloc.grams <= 0) continue
      const key = `${lot.group}|${lot.storeId}`
      const row = picks.get(key) ?? { group: lot.group, storeId: lot.storeId, grams: 0 }
      row.grams += alloc.grams
      picks.set(key, row)
    }
  }
  const pickRows = [...picks.values()].sort((a, b) => a.storeId.localeCompare(b.storeId) || a.group.localeCompare(b.group))
  const stores = [...new Set(pickRows.map((row) => row.storeId))]

  return (
    <AppShell
      role="kitchen"
      appName="Yoake Kitchen · Hub Sakai"
      tabs={[
        { id: 'plan', label: 'Plan', icon: 'plan', badge: active.length },
        { id: 'prep', label: 'Stores', icon: 'store' },
        { id: 'checkin', label: 'Check-in', icon: 'scale' },
        { id: 'dispatch', label: 'Dispatch', icon: 'truck' },
      ]}
      active={tab}
      onTab={(id) => setTab(id as 'plan' | 'prep' | 'checkin' | 'dispatch')}
    >
      <div className="mb-3 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-paper p-3 shadow-sm">
          <p className="text-[11px] text-muted">{locked ? 'Meals to cook' : 'Meals ordered so far'}</p>
          <p className="font-display text-3xl tabular-nums" data-testid="kitchen-holding">
            <span key={totalMeals} className="meal-pop inline-block">{totalMeals}</span>
          </p>
        </div>
        <div className="rounded-2xl bg-paper p-3 shadow-sm">
          <p className="text-[11px] text-muted">Status</p>
          <p className="text-sm font-semibold leading-snug">
            {locked ? 'Orders locked · plan is final' : 'Orders still coming in · plan may change'}
          </p>
        </div>
      </div>

      {tab === 'plan' && (
        <div className="space-y-2">
          {locked && byRecipe.length > 0 && (
            <div className="rise rounded-2xl border-2 border-ink bg-white p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold">Printed at 22:00</p>
                <span className="rounded-full bg-[#06c167] px-2 py-0.5 text-[11px] font-semibold text-white">✓ Payments captured</span>
              </div>
              <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Prep sheet · total ingredients</p>
              <p className="mt-0.5 text-[13px] leading-snug">
                {[...new Set(pickRows.map((row) => row.group))]
                  .map((group) => `${GROUP_TITLE[group]} ${formatKg(pickRows.filter((row) => row.group === group).reduce((sum, row) => sum + row.grams, 0) / 1000)} kg`)
                  .join(' · ')}
              </p>
              <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">Labels · one per box</p>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {active.map((order) => {
                  const recipe = recipeById(order.recipeId)
                  return (
                    <div key={order.id} className="rounded-lg border border-dashed border-ink/40 p-2 text-[11px] leading-snug">
                      <p className="font-bold">{recipe?.shortName} × {order.meals}</p>
                      <p className="truncate">{BUYERS.find((b) => b.id === order.buyerId)?.shortName}</p>
                      <p className="font-semibold text-persimmon">Allergens: {recipe?.allergens.length ? recipe.allergens.join(', ') : 'none'}</p>
                      <p className="text-muted">Eat by 14 Dec 12:00 · keep ≤10°C</p>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          <ProductionPlan now={now} locked={locked} totalMeals={totalMeals} batches={byRecipe.map((row) => ({ name: row.recipe.shortName, meals: row.meals }))} />
          {byRecipe.length > 0 && <p className="pt-2 text-sm font-bold">Orders by dish</p>}
          {byRecipe.length === 0 && <p className="text-sm text-muted">No orders yet. They appear here the moment a buyer checks out.</p>}
          {byRecipe.map(({ recipe, meals, orders }) => (
            <article key={`${recipe.id}-${meals}`} className="rise rounded-2xl bg-paper p-3 shadow-sm">
              <div className="flex items-baseline justify-between">
                <p className="font-semibold">{recipe.name}</p>
                <p className="font-display text-2xl tabular-nums">{meals}</p>
              </div>
              <ul className="mt-1 space-y-0.5 text-xs text-muted">
                {orders.map((order) => (
                  <li key={order.id} className="flex justify-between">
                    <span>{BUYERS.find((b) => b.id === order.buyerId)?.shortName}</span>
                    <span>
                      {order.meals} · {order.status === 'held' ? 'on hold' : order.status}
                    </span>
                  </li>
                ))}
              </ul>
              {locked && (
                <ol className="mt-2 list-decimal space-y-0.5 border-t border-line pl-4 pt-2 text-xs">
                  {recipe.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              )}
            </article>
          ))}
        </div>
      )}

      {tab === 'prep' && (
        <div className="space-y-3">
          <p className="text-sm font-bold">All stores tonight</p>
          <ul className="divide-y divide-line rounded-2xl bg-paper px-3 shadow-sm">
            {STORES.filter((store) => !store.isHub).map((store) => {
              const lots = engine.lots.filter((lot) => lot.storeId === store.id)
              const h = engine.handovers?.[store.id]
              const stop = pickupStops(engine).find((row) => row.id === `pick-${store.id}`)
              const status = stop ? stopStatus(engine, stop, now) : 'upcoming'
              const label =
                lots.length === 0
                  ? ['No surplus yet', 'bg-line text-muted']
                  : now >= 1380
                    ? ['Checked in', 'bg-matcha text-white']
                    : status === 'done'
                      ? ['Collected · on the way', 'bg-[#06c167] text-white']
                      : status === 'arrived'
                        ? ['Driver at store', 'bg-gold']
                        : h
                          ? ['Supply confirmed', 'bg-night text-cream']
                          : ['Registered · not confirmed', 'bg-cream text-persimmon']
              return (
                <li key={store.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0">
                    <b>{store.shortName}</b>
                    <span className="block truncate text-[11px] text-muted">
                      {lots.length === 0
                        ? '—'
                        : `${h?.slot ?? 'slot not set'} · ${h ? (h.method === 'driver' ? 'driver' : 'own truck') : ''} ${h ? `${h.crates} crates` : `${lots.length} items`}`}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${label[1]}`}>{label[0]}</span>
                </li>
              )
            })}
          </ul>
          <p className="pt-1 text-sm font-bold">Pick list by store</p>
          <p className="text-xs text-muted">Only what buyers ordered is cooked. The rest goes to the feed recycler.</p>
          {stores.length === 0 && <p className="text-sm text-muted">Nothing reserved yet.</p>}
          {stores.map((storeId) => (
            <div key={storeId} className="rounded-2xl bg-paper p-3 shadow-sm">
              <p className="font-semibold">{storeById(storeId)?.name}</p>
              <ul className="mt-1 divide-y divide-line">
                {pickRows
                  .filter((row) => row.storeId === storeId)
                  .map((row) => (
                    <li key={`${row.group}-${row.storeId}`} className="flex items-center justify-between py-1.5 text-sm">
                      <span>
                        <Icon name={catalogFor(row.group).icon} size={14} className="inline" /> {GROUP_TITLE[row.group]}
                      </span>
                      <span className="font-semibold tabular-nums">{formatGrams(row.grams)}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          {locked && (
            <p className="rounded-2xl border border-line px-3 py-2.5 text-xs text-muted">
              Not ordered: {formatKg(recycler)} kg goes to the feed recycler instead of the incinerator.
            </p>
          )}
          {locked && byRecipe.length > 0 && (
            <p className="text-xs text-muted">Labels: {byRecipe.map((row) => `${row.meals} × ${recipeById(row.recipe.id)?.shortName}`).join(' · ')}</p>
          )}
        </div>
      )}
      {tab === 'checkin' && <CheckIn />}
      {tab === 'dispatch' && (
        <div className="space-y-2">
          <p className="text-sm font-bold">Morning dispatch · cold van leaves 05:30</p>
          {!engine.cookedApplied && <p className="text-xs text-muted">Boxes are packed per buyer after cooking. The driver app shows the route.</p>}
          {dropStops(engine).map((stop) => {
            const status = stopStatus(engine, stop, now)
            return (
              <div key={stop.id} className="flex items-center justify-between rounded-2xl bg-paper p-3 text-sm shadow-sm">
                <span className="min-w-0">
                  <b>{stop.window}</b> · {stop.place}
                  <span className="block truncate text-[11px] text-muted">{stop.lines.join(' · ')}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold">
                  {!engine.cookedApplied ? 'cooking' : status === 'done' ? '✓ delivered' : status === 'arrived' ? 'at door' : 'packed'}
                </span>
              </div>
            )
          })}
          {engine.orders.some((order) => order.status !== 'cancelled' && order.fulfilment === 'pickup') && (
            <p className="text-xs text-muted">Collect-at-hub orders wait at the kitchen dock from 07:00.</p>
          )}
        </div>
      )}
    </AppShell>
  )
}

const CAPACITY = 240

/** Tonight's production run: capacity, and a station timeline the kitchen works through. */
function ProductionPlan({ now, locked, totalMeals, batches }: { now: number; locked: boolean; totalMeals: number; batches: { name: string; meals: number }[] }) {
  const rows: [number, string, string][] = [
    [1380, '23:00', 'Crates arrive · weigh and check labels'],
    [1410, '23:30', 'Wash and cut · 2 prep cooks'],
    ...batches.slice(0, 3).map((batch, index): [number, string, string] => [1470 + index * 60, `0${index}:30`, `Cook batch ${index + 1} · ${batch.name} × ${batch.meals}`]),
    [1650, '03:30', 'Blast chill to ≤10°C within 90 min'],
    [1710, '04:30', 'Pack per buyer · allergen and use-by labels'],
    [1770, '05:30', 'Cold van leaves'],
  ]
  const usage = Math.min(1, totalMeals / CAPACITY)
  return (
    <div className="rounded-2xl bg-paper p-3 shadow-sm">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-bold">{locked ? 'Tonight’s production run' : 'Draft run · final at 22:00'}</p>
        <p className="text-xs text-muted tabular-nums">
          {totalMeals}/{CAPACITY} meals · 3 cooks
        </p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-matcha transition-all" style={{ width: `${usage * 100}%` }} />
      </div>
      <ol className="mt-3 space-y-0">
        {rows.map(([start, time, label], index) => {
          const end = rows[index + 1]?.[0] ?? start + 60
          const state = now >= end ? 'done' : now >= start ? 'now' : 'next'
          return (
            <li key={label} className="flex items-center gap-3 py-1 text-[13px]">
              <span className="w-10 shrink-0 tabular-nums text-muted">{time}</span>
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${state === 'done' ? 'bg-matcha' : state === 'now' ? 'live-dot bg-persimmon' : 'bg-line'}`} />
              <span className={state === 'now' ? 'font-semibold' : state === 'done' ? 'text-muted line-through' : ''}>{label}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/* Simulated kitchen scale readings (demo). Store D is short on purpose to show what happens. */
const SCALE: Record<string, number> = { a: 0.99, b: 1.01, c: 0.98, d: 0.86, hub: 1 }
const TOLERANCE = 0.05

function CheckIn() {
  const engine = useApp((state) => state.engine)
  if (!engine.cutOffApplied) {
    return (
      <div className="space-y-2 text-sm">
        <p className="rounded-2xl bg-paper p-3 shadow-sm">Check-in starts when the driver arrives (21:00–23:00).</p>
        <p className="text-xs leading-relaxed text-muted">
          Every crate is weighed on arrival and its label is checked. Stores are paid on the weighed kg, not on what they typed, so
          over-stating has no upside.
        </p>
      </div>
    )
  }
  const stores = [...new Set(engine.lots.map((lot) => lot.storeId))]
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">Weighed on arrival vs what each store confirmed. Tolerance ±5%.</p>
      {stores.map((storeId) => {
        const lots = engine.lots.filter((lot) => lot.storeId === storeId)
        const declared = lots.reduce((sum, lot) => sum + (lot.confirmedKg ?? lot.preKg), 0)
        const weighed = Math.round(declared * (SCALE[storeId] ?? 1) * 10) / 10
        const diff = declared ? weighed / declared - 1 : 0
        const ok = Math.abs(diff) <= TOLERANCE
        const typed = lots.filter((lot) => lot.expirySource === 'manual').length
        return (
          <div key={storeId} className={`rounded-2xl border p-3 ${ok ? 'border-line bg-paper' : 'border-persimmon bg-persimmon/5'}`}>
            <div className="flex items-center justify-between">
              <p className="font-semibold">{storeById(storeId)?.shortName}</p>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ok ? 'bg-matcha/15 text-matcha' : 'bg-persimmon text-white'}`}>
                {ok ? '✓ Matches' : `⚠ ${Math.round(diff * 100)}%`}
              </span>
            </div>
            <p className="mt-1 text-sm tabular-nums">
              Confirmed {formatKg(declared)} kg → weighed {formatKg(weighed)} kg
            </p>
            <p className="text-xs text-muted">
              Use-by: {lots.length - typed} from label{typed ? ` · ${typed} typed, checked by hand` : ' · all verified'}
            </p>
            {!ok && (
              <p className="mt-2 text-xs leading-relaxed">
                Flagged. The store is paid on {formatKg(weighed)} kg, and its forecast for the next 28 nights uses this shortfall, so
                fewer of its kilos are offered to buyers until it is accurate again.
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
