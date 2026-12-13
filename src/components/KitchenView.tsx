import { useState } from 'react'
import { BUYERS, GROUP_TITLE, RECIPES, catalogFor, recipeById, storeById } from '../data'
import { impactStats } from '../engine'
import { formatGrams, formatKg } from '../format'
import { useApp } from '../store'
import type { Group } from '../types'
import { AppShell } from './AppShell'

/** Kitchen app: watches orders come in, then turns them into a pick list and cooking plan. */
export function KitchenView() {
  const engine = useApp((state) => state.engine)
  const [tab, setTab] = useState<'orders' | 'prep'>('orders')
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
        { id: 'orders', label: 'Orders', icon: '🧾', badge: active.length },
        { id: 'prep', label: 'Pickup & prep', icon: '🔪' },
      ]}
      active={tab}
      onTab={(id) => setTab(id as 'orders' | 'prep')}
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

      {tab === 'orders' && (
        <div className="space-y-2">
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
          <p className="text-xs text-muted">Pick list by store. The driver collects 21:00–23:00 and brings it to this kitchen.</p>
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
                        {catalogFor(row.group).icon} {GROUP_TITLE[row.group]}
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
    </AppShell>
  )
}
