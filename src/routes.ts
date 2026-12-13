import { BUYERS, RECIPES, STORES } from './data'
import type { EngineState } from './types'

/* Driver runs, shared by the driver, kitchen, store and buyer apps.
   Night: collect crates from stores 21:00–23:00. Morning: deliver meals 05:30–07:30. */

export type StopStatus = 'upcoming' | 'arrived' | 'done'

export interface Stop {
  id: string
  kind: 'pickup' | 'drop'
  place: string
  address: string
  window: string
  start: number
  code: string
  method: 'driver' | 'truck'
  lines: string[]
  chilled: number
}

function slotStart(slot: string) {
  const [h, m] = slot.split('–')[0].split(':').map(Number)
  return h * 60 + m
}

function hashCode(text: string) {
  let h = 7
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) % 9000
  return String(1000 + h)
}

export function deliveryCode(buyerId: string) {
  return hashCode(`drop-${buyerId}`)
}

const DEFAULT_SLOTS = ['21:00–21:30', '21:30–22:00', '22:00–22:30', '22:30–23:00']

export function pickupStops(engine: EngineState): Stop[] {
  return STORES.filter((store) => !store.isHub && engine.lots.some((lot) => lot.storeId === store.id))
    .map((store, index) => {
      const h = engine.handovers?.[store.id]
      const slot = h?.slot ?? DEFAULT_SLOTS[index % DEFAULT_SLOTS.length]
      const kg = engine.lots.filter((lot) => lot.storeId === store.id).reduce((sum, lot) => sum + (lot.confirmedKg ?? lot.preKg), 0)
      const crates = h?.crates ?? Math.ceil(kg / 8)
      return {
        id: `pick-${store.id}`,
        kind: 'pickup' as const,
        place: store.name,
        address: store.address,
        window: slot,
        start: slotStart(slot),
        code: h?.code ?? hashCode(`pick-${store.id}`),
        method: h?.method ?? 'driver',
        lines: [`${crates} crates · about ${Math.round(kg)} kg`],
        chilled: h?.chilled ?? 1,
      }
    })
    .sort((a, b) => a.start - b.start)
}

export function dropStops(engine: EngineState): Stop[] {
  const live = engine.orders.filter((order) => order.status !== 'cancelled' && order.fulfilment !== 'pickup')
  return BUYERS.filter((buyer) => live.some((order) => order.buyerId === buyer.id)).map((buyer, index) => {
    const mine = live.filter((order) => order.buyerId === buyer.id)
    const lines = RECIPES.map((recipe) => {
      const meals = mine.filter((order) => order.recipeId === recipe.id).reduce((sum, order) => sum + order.meals, 0)
      return meals ? `${meals} × ${recipe.shortName}` : ''
    }).filter(Boolean)
    const start = 1770 + index * 25
    return {
      id: `drop-${buyer.id}`,
      kind: 'drop' as const,
      place: buyer.name,
      address: buyer.dropAddress,
      window: `${String(Math.floor((start % 1440) / 60)).padStart(2, '0')}:${String(start % 60).padStart(2, '0')}`,
      start,
      code: deliveryCode(buyer.id),
      method: 'driver' as const,
      lines,
      chilled: Math.ceil(mine.reduce((sum, order) => sum + order.meals, 0) / 20),
    }
  })
}

/** A stop's status: what the driver tapped, or where the clock says it should be. */
export function stopStatus(engine: EngineState, stop: Stop, now: number): StopStatus {
  const logged = engine.driverLog?.[stop.id]
  if (logged) return logged
  if (stop.kind === 'drop' && !engine.cookedApplied) return 'upcoming'
  if (now >= stop.start + 20) return 'done'
  if (now >= stop.start) return 'arrived'
  return 'upcoming'
}
