import {
  BUYERS,
  CLOCKS,
  COOKING_DATE,
  GROUP_NOUN,
  HISTORY_RATIOS,
  INCINERATION_YEN_PER_KG,
  RECIPES,
  STORES,
  YAMABUKI_SHARE,
  clockRank,
  collectionTemperatures,
  recipeById,
  storeById,
} from './data'
import { formatKg, pct } from './format'
import { defaultTimeline, fmtMinute, minuteOfClock, nowMinute } from './time'
import type {
  ClockId,
  EngineState,
  Group,
  History,
  RegisterInput,
  SurplusLot,
} from './types'

export type Result = { ok: true; state: EngineState } | { ok: false; error: string }

function clone<T>(value: T): T {
  return structuredClone(value)
}

function hash(text: string) {
  let h = 0
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0
  return h
}

/* How much of the 16:00 estimate usually survives to closing differs by item:
   leafy greens and fish sell late, onions and potatoes rarely do. */
const GROUP_REMAIN: Partial<Record<Group, number>> = {
  leafy: 0.8, salmon: 0.85, bread: 0.93,
}

function historyKey(storeId: string, group: Group) {
  return `${storeId}|${group}`
}

export function createEngine(): EngineState {
  const history: History = {}
  for (const store of STORES) {
    for (const group of Object.keys(GROUP_NOUN) as Group[]) {
      const shift = hash(`${store.id}:${group}`) % HISTORY_RATIOS.length
      const ratios = HISTORY_RATIOS.slice(shift).concat(HISTORY_RATIOS.slice(0, shift))
      history[historyKey(store.id, group)] = ratios.map((ratio, index) => {
        const preKg = 3 + ((index + shift) % 5)
        const factor = GROUP_REMAIN[group] ?? 1
        return { preKg, confirmedKg: Math.round(preKg * Math.min(1, ratio * factor) * 100) / 100 }
      })
    }
  }
  const state: EngineState = {
    timeline: defaultTimeline(),
    ticks: [],
    clock: '16:00',
    lots: [],
    orders: [],
    history,
    loggedKeys: [],
    everOpen: [],
    highlightIds: [],
    banner: null,
    notices: [],
    feed: [],
    cutOffApplied: false,
    cookedApplied: false,
    deliveredApplied: false,
    temps: null,
    seq: 1,
  }
  snapshot(state, 'Market opens · waiting for stores')
  return state
}

/** Record the orderable count of every dish and the free grams of every ingredient, like a price tick. */
export function snapshot(state: EngineState, text: string) {
  const meals: Record<string, number> = {}
  for (const recipe of RECIPES) meals[recipe.id] = shownMeals(rawMeals(state, recipe.id))
  const grams: Record<string, number> = {}
  for (const group of Object.keys(GROUP_NOUN) as Group[]) grams[group] = Math.max(0, availableGrams(state, group))
  if (!state.ticks) state.ticks = []
  state.ticks.push({ id: (state.ticks[state.ticks.length - 1]?.id ?? -1) + 1, clock: fmtMinute(Math.max(nowMinute(state), minuteOfClock(state.clock))), text, meals, grams })
  if (state.ticks.length > 80) state.ticks = state.ticks.slice(-80)
}

function nextId(state: EngineState, prefix: string) {
  const id = `${prefix}-${state.seq}`
  state.seq += 1
  return id
}

export function percentile10(values: number[]) {
  if (values.length < 14) return 0.73
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.ceil(0.1 * sorted.length) - 1
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank))]
}

export function ratioFor(history: History, storeId: string, group: Group) {
  const days = history[historyKey(storeId, group)] ?? []
  const ratios = days.map((day) => (day.preKg === 0 ? 0 : day.confirmedKg / day.preKg))
  return percentile10(ratios)
}

export function ratioSeries(state: EngineState, storeId: string, group: Group) {
  const days = state.history[historyKey(storeId, group)] ?? []
  const ratios = days.map((day) => (day.preKg === 0 ? 0 : day.confirmedKg / day.preKg))
  const updated = state.loggedKeys.includes(historyKey(storeId, group))
  const p10 = percentile10(ratios)
  const previousP10 = updated ? percentile10(ratios.slice(0, -1)) : p10
  return { ratios, p10, previousP10, updated }
}

export function forecastCopy(state: EngineState, storeId: string, group: Group) {
  const series = ratioSeries(state, storeId, group)
  const now = pct(series.p10)
  const days = series.ratios.length
  if (series.updated && Math.round(series.previousP10 * 100) !== Math.round(series.p10 * 100)) {
    return `Forecast updated · ${pct(series.previousP10)} → ${now} · P10 of last ${days} days`
  }
  if (series.updated) {
    return `Forecast updated · AI forecast: ${now} of tonight's estimate will remain at closing · P10 of last ${days} days`
  }
  return `AI forecast: ${now} of tonight's estimate will remain at closing · P10 of last ${days} days`
}

export function sellableGrams(lot: SurplusLot, history: History) {
  if (lot.confirmedKg != null) return Math.round(lot.confirmedKg * 1000)
  return Math.round(lot.preKg * ratioFor(history, lot.storeId, lot.group) * 1000)
}

export function availableGrams(state: EngineState, group: Group) {
  return state.lots
    .filter((lot) => lot.group === group && lot.expiry >= COOKING_DATE)
    .reduce((sum, lot) => sum + sellableGrams(lot, state.history) - lot.reservedG, 0)
}

export function rawMeals(state: EngineState, recipeId: string) {
  const recipe = recipeById(recipeId)
  if (!recipe || recipe.needs.length === 0) return 0
  let min = Infinity
  for (const need of recipe.needs) {
    min = Math.min(min, Math.floor(availableGrams(state, need.group) / need.grams))
  }
  if (!Number.isFinite(min) || min < 0) return 0
  return min
}

/** Meals of one dish still makeable once the other dishes already in this buyer's cart take their shared ingredients. */
export function rawMealsWithCart(state: EngineState, recipeId: string, cart: { recipeId: string; meals: number }[]) {
  const recipe = recipeById(recipeId)
  if (!recipe || recipe.needs.length === 0) return 0
  let min = Infinity
  for (const need of recipe.needs) {
    const taken = cart
      .filter((line) => line.recipeId !== recipeId)
      .reduce((sum, line) => sum + line.meals * (recipeById(line.recipeId)?.needs.find((n) => n.group === need.group)?.grams ?? 0), 0)
    min = Math.min(min, Math.floor((availableGrams(state, need.group) - taken) / need.grams))
  }
  return Number.isFinite(min) ? Math.max(0, min) : 0
}

export function shownMeals(raw: number) {
  if (raw < 10) return 0
  return Math.floor(raw / 10) * 10
}

export function cardStatus(state: EngineState, recipeId: string, shown: number) {
  if (shown >= 10) return 'open' as const
  if (state.everOpen.includes(recipeId) || state.orders.some((order) => order.recipeId === recipeId)) {
    return 'soldout' as const
  }
  return 'waiting' as const
}

export function orderingOpen(clock: ClockId) {
  const rank = clockRank(clock)
  return rank >= clockRank('18:30') && rank < clockRank('22:00')
}

export function canOrder(state: EngineState) {
  return orderingOpen(state.clock) && !state.cutOffApplied
}

export function canRegister(state: EngineState) {
  return clockRank(state.clock) < clockRank('21:00') && !state.cutOffApplied
}

export function clockToIso(clock: ClockId) {
  const day = clock === '04:00' || clock === '07:30' ? '2026-12-14' : '2026-12-13'
  return `${day}T${clock}:00`
}

function markOpen(state: EngineState) {
  for (const recipe of RECIPES) {
    if (shownMeals(rawMeals(state, recipe.id)) >= 10 && !state.everOpen.includes(recipe.id)) {
      state.everOpen.push(recipe.id)
    }
  }
}

function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? ''
  if (names.length === 2) return `${names[0]} & ${names[1]}`
  return `${names[0]}, ${names[1]} & ${names.length - 2} more`
}

function dishTransitions(prev: EngineState, next: EngineState) {
  const namesNew: string[] = []
  const namesBack: string[] = []
  const ids: string[] = []
  for (const recipe of RECIPES) {
    const before = shownMeals(rawMeals(prev, recipe.id))
    const after = shownMeals(rawMeals(next, recipe.id))
    if (before < 10 && after >= 10) {
      ids.push(recipe.id)
      if (prev.everOpen.includes(recipe.id)) namesBack.push(recipe.name)
      else namesNew.push(recipe.name)
    }
  }
  ids.sort((a, b) => (a === 'risotto' ? -1 : b === 'risotto' ? 1 : 0))
  return { ids, namesNew, namesBack }
}

function lineFor(prefix: string, names: string[], label: string) {
  if (names.length > 2 && names.some((name) => name.includes('Tomato risotto'))) {
    return `${prefix}: Tomato risotto just became available from ${label} (+${names.length - 1} more)`
  }
  if (names.length > 2) return `${prefix}: ${names.length} dishes just became available from ${label}`
  return `${prefix}: ${joinNames(names)} just became available from ${label}`
}

function bannerText(prev: EngineState, next: EngineState, label: string) {
  const change = dishTransitions(prev, next)
  const parts: string[] = []
  if (change.namesNew.length) parts.push(lineFor('New', change.namesNew, label))
  if (change.namesBack.length) parts.push(lineFor('Back', change.namesBack, label))
  return { banner: parts.join(' ') || null, ids: change.ids }
}

function validateRegistration(state: EngineState, input: RegisterInput) {
  if (!canRegister(state)) return 'Pre-register is closed. Confirm actual kg at closing.'
  if (!input.itemName.trim()) return 'Enter an item name.'
  if (!Number.isFinite(input.preKg) || input.preKg <= 0) return 'Enter a weight in kg.'
  if (input.expiry < COOKING_DATE) return 'Use-by date must be tomorrow or later'
  const existing = state.lots.find((lot) => lot.storeId === input.storeId && lot.group === input.group)
  if (existing && existing.reservedG > 0) return 'This ingredient is already promised to orders.'
  return null
}

export function preRegisterMany(state: EngineState, entries: RegisterInput[]): Result {
  if (entries.length === 0) return { ok: false, error: 'Nothing to register.' }
  for (const entry of entries) {
    const error = validateRegistration(state, entry)
    if (error) return { ok: false, error }
  }
  const prev = state
  const next = clone(state)
  const store = storeById(entries[0].storeId)
  const label = store?.shortName ?? 'Store'
  let total = 0
  for (const entry of entries) {
    const current = next.lots.find((lot) => lot.storeId === entry.storeId && lot.group === entry.group)
    if (current) {
      current.itemName = entry.itemName.trim()
      current.preKg = entry.preKg
      current.expiry = entry.expiry
      current.sku = entry.sku
      current.photo = entry.photo
      current.expirySource = entry.expirySource
    } else {
      next.lots.push({
        id: `lot-${entry.storeId}-${entry.group}`,
        storeId: entry.storeId,
        group: entry.group,
        itemName: entry.itemName.trim(),
        preKg: entry.preKg,
        confirmedKg: null,
        expiry: entry.expiry,
        reservedG: 0,
        sku: entry.sku,
        photo: entry.photo,
        expirySource: entry.expirySource,
      })
    }
    total += entry.preKg
    next.feed.unshift({
      id: nextId(next, 'feed'),
      text: `${label} registered ${formatKg(entry.preKg)} kg of ${GROUP_NOUN[entry.group]}`,
    })
  }
  next.feed.unshift({
    id: nextId(next, 'feed'),
    text: `${label} registered ${formatKg(total)} kg tonight`,
  })
  next.feed = next.feed.slice(0, 40)
  const banner = bannerText(prev, next, label)
  next.banner = banner.banner
  next.highlightIds = banner.ids
  markOpen(next)
  snapshot(next, `${label} +${formatKg(total)} kg registered`)
  return { ok: true, state: next }
}

export function preRegister(state: EngineState, input: RegisterInput) {
  return preRegisterMany(state, [input])
}

function resolveShortfall(state: EngineState, lot: SurplusLot) {
  const sellable = Math.round((lot.confirmedKg ?? 0) * 1000)
  const promisedG = lot.reservedG
  if (lot.reservedG <= sellable) return

  const destTotals = new Map<string, number>()
  let guard = 0
  while (lot.reservedG > sellable && guard < 10000) {
    guard += 1
    const need = lot.reservedG - sellable
    const dest = state.lots
      .filter((other) => other.id !== lot.id && other.group === lot.group && other.expiry >= COOKING_DATE)
      .map((other) => ({ other, free: sellableGrams(other, state.history) - other.reservedG }))
      .filter((row) => row.free > 0)
      .sort(
        (a, b) =>
          a.other.expiry.localeCompare(b.other.expiry) || a.other.storeId.localeCompare(b.other.storeId),
      )[0]
    if (!dest) break
    const orders = state.orders
      .filter(
        (order) => order.status !== 'cancelled' && order.allocations.some((row) => row.lotId === lot.id && row.grams > 0),
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    let moved = 0
    for (const order of orders) {
      if (moved >= need || moved >= dest.free) break
      const alloc = order.allocations.find((row) => row.lotId === lot.id && row.grams > 0)
      if (!alloc) continue
      const grams = Math.min(alloc.grams, dest.free - moved, need - moved)
      alloc.grams -= grams
      if (alloc.grams === 0) order.allocations = order.allocations.filter((row) => row.grams > 0)
      const destAlloc = order.allocations.find((row) => row.lotId === dest.other.id)
      if (destAlloc) destAlloc.grams += grams
      else order.allocations.push({ lotId: dest.other.id, grams })
      lot.reservedG -= grams
      dest.other.reservedG += grams
      moved += grams
    }
    if (moved === 0) break
    destTotals.set(dest.other.storeId, (destTotals.get(dest.other.storeId) ?? 0) + moved)
  }

  let cancelGuard = 0
  while (lot.reservedG > sellable && cancelGuard < 20) {
    cancelGuard += 1
    const order = state.orders
      .filter(
        (row) => row.status !== 'cancelled' && row.allocations.some((alloc) => alloc.lotId === lot.id && alloc.grams > 0),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))[0]
    if (!order) break
    for (const alloc of order.allocations) {
      const src = state.lots.find((row) => row.id === alloc.lotId)
      if (src) src.reservedG = Math.max(0, src.reservedG - alloc.grams)
    }
    order.allocations = []
    order.status = 'cancelled'
    order.paymentStatus = 'released'
    const text = 'Sorry, not enough ingredients tonight. Your card was not charged.'
    state.notices.push({ id: nextId(state, 'notice'), buyerId: order.buyerId, kind: 'cancel', text })
    const buyer = BUYERS.find((row) => row.id === order.buyerId)
    state.feed.unshift({
      id: nextId(state, 'feed'),
      text: `${buyer?.shortName ?? 'A buyer'}'s order was cancelled. The card was not charged.`,
    })
  }

  if (destTotals.size > 0) {
    const parts = [...destTotals.entries()].map(([storeId, grams]) => {
      const name = storeById(storeId)?.shortName ?? storeId
      return `${grams} g from ${name}`
    })
    const name = storeById(lot.storeId)?.shortName ?? 'Store'
    const text = `${name} confirmed ${formatKg(lot.confirmedKg ?? 0)} kg of ${GROUP_NOUN[lot.group]} (${formatKg(promisedG / 1000)} kg was already promised). Reallocated ${parts.join(' and ')}.`
    state.notices.push({ id: nextId(state, 'notice'), buyerId: null, kind: 'realloc', text })
    state.feed.unshift({ id: nextId(state, 'feed'), text })
    state.banner = text
  }
}

export function confirmLot(state: EngineState, lotId: string, confirmedKg: number): Result {
  if (state.clock !== '21:00' || state.cutOffApplied) {
    return { ok: false, error: 'Actual kg is confirmed at 21:00 closing.' }
  }
  if (!Number.isFinite(confirmedKg) || confirmedKg < 0) return { ok: false, error: 'Enter a weight in kg.' }
  const next = clone(state)
  const lot = next.lots.find((row) => row.id === lotId)
  if (!lot) return { ok: false, error: 'That lot is not registered.' }
  const key = historyKey(lot.storeId, lot.group)
  if (next.loggedKeys.includes(key)) return { ok: false, error: 'Already confirmed for tonight.' }
  lot.confirmedKg = Math.round(confirmedKg * 1000) / 1000
  const before = ratioSeries(next, lot.storeId, lot.group)
  next.history[key].push({ preKg: lot.preKg, confirmedKg: lot.confirmedKg })
  next.loggedKeys.push(key)
  const after = ratioSeries(next, lot.storeId, lot.group)
  next.banner =
    Math.round(before.p10 * 100) !== Math.round(after.p10 * 100)
      ? `Forecast updated · ${pct(before.p10)} → ${pct(after.p10)}`
      : 'Forecast updated'
  resolveShortfall(next, lot)
  markOpen(next)
  snapshot(next, `${storeById(lot.storeId)?.shortName ?? 'Store'} confirmed ${formatKg(lot.confirmedKg)} kg of ${GROUP_NOUN[lot.group]}`)
  return { ok: true, state: next }
}

function allocate(state: EngineState, group: Group, grams: number) {
  let remaining = grams
  const taken: { lotId: string; grams: number }[] = []
  const lots = state.lots
    .filter((lot) => lot.group === group && lot.expiry >= COOKING_DATE)
    .sort((a, b) => a.expiry.localeCompare(b.expiry) || a.storeId.localeCompare(b.storeId) || a.id.localeCompare(b.id))
  for (const lot of lots) {
    if (remaining <= 0) break
    const free = sellableGrams(lot, state.history) - lot.reservedG
    const take = Math.min(Math.max(0, free), remaining)
    if (take <= 0) continue
    lot.reservedG += take
    taken.push({ lotId: lot.id, grams: take })
    remaining -= take
  }
  return { taken, remaining }
}

export function placeOrder(
  state: EngineState,
  input: { buyerId: string; recipeId: string; meals: number; fulfilment?: 'delivery' | 'pickup'; payment?: 'card' | 'invoice' },
): Result {
  const recipe = recipeById(input.recipeId)
  const buyer = BUYERS.find((row) => row.id === input.buyerId)
  if (!recipe || !buyer) return { ok: false, error: 'Unknown order.' }
  if (!canOrder(state)) return { ok: false, error: 'Orders are closed.' }
  if (!Number.isInteger(input.meals) || input.meals <= 0 || input.meals % 10 !== 0) {
    return { ok: false, error: 'Meals must be a multiple of 10.' }
  }
  const shown = shownMeals(rawMeals(state, recipe.id))
  if (shown < 10) {
    const status = cardStatus(state, recipe.id, shown)
    return {
      ok: false,
      error: status === 'soldout' ? 'Sold out — more may appear as stores register' : 'Waiting for ingredients',
    }
  }
  if (input.meals > shown) return { ok: false, error: `Only ${shown} meals left for ${recipe.name}.` }

  const next = clone(state)
  const allocations: { lotId: string; grams: number }[] = []
  for (const need of recipe.needs) {
    const result = allocate(next, need.group, need.grams * input.meals)
    if (result.remaining > 0) return { ok: false, error: 'Could not reserve ingredients.' }
    allocations.push(...result.taken)
  }
  next.orders.push({
    id: nextId(next, 'ord'),
    buyerId: buyer.id,
    recipeId: recipe.id,
    meals: input.meals,
    fulfilment: input.fulfilment ?? 'delivery',
    payment: input.payment ?? 'card',
    status: 'held',
    paymentStatus: 'authorized',
    createdAt: clockToIso(next.clock),
    allocations,
  })
  next.feed.unshift({
    id: nextId(next, 'feed'),
    text: `${buyer.shortName} ordered ${input.meals} × ${recipe.shortName}`,
  })
  next.feed = next.feed.slice(0, 40)
  next.banner = null
  next.highlightIds = []
  markOpen(next)
  snapshot(next, `${buyer.shortName} bought ${input.meals} × ${recipe.shortName}`)
  return { ok: true, state: next }
}

export function placeOrders(
  state: EngineState,
  lines: { buyerId: string; recipeId: string; meals: number; fulfilment?: 'delivery' | 'pickup'; payment?: 'card' | 'invoice' }[],
): Result {
  if (lines.length === 0) return { ok: false, error: 'Your cart is empty.' }
  let current = state
  for (const line of lines) {
    const result = placeOrder(current, line)
    if (!result.ok) return result
    current = result.state
  }
  return { ok: true, state: current }
}

function finalizeLots(state: EngineState) {
  for (const lot of state.lots) {
    if (lot.confirmedKg == null) {
      const ratio = ratioFor(state.history, lot.storeId, lot.group)
      lot.confirmedKg = Math.round(lot.preKg * ratio * 1000) / 1000
    }
    const key = historyKey(lot.storeId, lot.group)
    if (!state.loggedKeys.includes(key)) {
      state.history[key].push({ preKg: lot.preKg, confirmedKg: lot.confirmedKg })
      state.loggedKeys.push(key)
      resolveShortfall(state, lot)
    }
  }
}

export function applyClock(state: EngineState, clock: ClockId): EngineState {
  const next = clone(state)
  next.clock = clock
  if (clockRank(clock) >= clockRank('22:00') && !next.cutOffApplied) {
    finalizeLots(next)
    for (const order of next.orders) {
      if (order.status === 'held') {
        order.status = 'confirmed'
        order.paymentStatus = 'captured'
      }
    }
    next.temps = collectionTemperatures()
    next.cutOffApplied = true
    next.banner = null
    next.highlightIds = []
    snapshot(next, 'Market closed at 22:00 · orders captured')
  }
  if (clockRank(clock) >= clockRank('04:00') && !next.cookedApplied) {
    for (const order of next.orders) {
      if (order.status === 'confirmed') order.status = 'cooked'
    }
    next.cookedApplied = true
  }
  if (clockRank(clock) >= clockRank('07:30') && !next.deliveredApplied) {
    for (const order of next.orders) {
      if (order.status === 'cooked') order.status = 'delivered'
    }
    next.deliveredApplied = true
  }
  return next
}

export function rescuedKg(lot: SurplusLot, history: History) {
  if (lot.confirmedKg != null) return lot.confirmedKg
  return sellableGrams(lot, history) / 1000
}

export function impactStats(state: EngineState) {
  const kgRescued = state.lots.reduce((sum, lot) => sum + rescuedKg(lot, state.history), 0)
  const active = state.orders.filter((order) => order.status !== 'cancelled')
  const mealsSold = active.reduce((sum, order) => sum + order.meals, 0)
  const grossYen = active.reduce((sum, order) => sum + (recipeById(order.recipeId)?.priceYen ?? 0) * order.meals, 0)
  const yamabukiYen = Math.round(grossYen * YAMABUKI_SHARE)
  const platformYen = grossYen - yamabukiYen
  const incinerationYen = Math.round(kgRescued * INCINERATION_YEN_PER_KG)
  const recyclerKg = state.cutOffApplied
    ? state.lots.reduce((sum, lot) => sum + Math.max(0, sellableGrams(lot, state.history) - lot.reservedG), 0) / 1000
    : 0
  return { kgRescued, mealsSold, grossYen, yamabukiYen, platformYen, incinerationYen, recyclerKg }
}

export function storeRegisteredKg(state: EngineState, storeId: string) {
  return state.lots.filter((lot) => lot.storeId === storeId).reduce((sum, lot) => sum + lot.preKg, 0)
}

export interface Pick {
  group: Group
  storeId: string
  grams: number
}

export interface PlanRow {
  recipeId: string
  meals: number
  picks: Pick[]
}

export function kitchenPlan(state: EngineState): PlanRow[] {
  const active = state.orders.filter(
    (order) => order.status === 'confirmed' || order.status === 'cooked' || order.status === 'delivered',
  )
  const rows: PlanRow[] = []
  for (const recipe of RECIPES) {
    const orders = active.filter((order) => order.recipeId === recipe.id)
    if (orders.length === 0) continue
    const picks: Pick[] = []
    for (const order of orders) {
      for (const alloc of order.allocations) {
        const lot = state.lots.find((row) => row.id === alloc.lotId)
        if (!lot || alloc.grams <= 0) continue
        const existing = picks.find((pick) => pick.group === lot.group && pick.storeId === lot.storeId)
        if (existing) existing.grams += alloc.grams
        else picks.push({ group: lot.group, storeId: lot.storeId, grams: alloc.grams })
      }
    }
    picks.sort((a, b) => a.group.localeCompare(b.group) || a.storeId.localeCompare(b.storeId))
    rows.push({
      recipeId: recipe.id,
      meals: orders.reduce((sum, order) => sum + order.meals, 0),
      picks,
    })
  }
  return rows
}

export function heldSummary(state: EngineState) {
  const held = state.orders.filter((order) => order.status === 'held')
  return {
    count: held.length,
    meals: held.reduce((sum, order) => sum + order.meals, 0),
  }
}

export function tempIsHigh(celsius: number) {
  return celsius > 10
}

export const CLOCK_BUTTONS = CLOCKS.filter((clock) => clock.button)
