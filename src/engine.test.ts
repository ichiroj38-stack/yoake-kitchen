import assert from 'node:assert/strict'
import { HISTORY_RATIOS, templateEntries } from './data'
import { DEMO, demoDurationMs, engineAfter, engineAt } from './demo'
import {
  applyClock,
  cardStatus,
  confirmLot,
  createEngine,
  impactStats,
  kitchenPlan,
  percentile10,
  placeOrder,
  preRegister,
  ratioSeries,
  rawMeals,
  shownMeals,
  tempIsHigh,
} from './engine'
import type { EngineState, Group, Order } from './types'

function meals(state: EngineState, recipeId: string) {
  return shownMeals(rawMeals(state, recipeId))
}

function grams(state: EngineState, order: Order, storeId: string, group: Group) {
  return order.allocations.reduce((sum, alloc) => {
    const lot = state.lots.find((item) => item.id === alloc.lotId)
    if (!lot || lot.storeId !== storeId || lot.group !== group) return sum
    return sum + alloc.grams
  }, 0)
}

assert.equal(HISTORY_RATIOS.length, 28)
assert.equal(percentile10([...HISTORY_RATIOS]), 0.78)
assert.equal(percentile10([0.5, 0.8, 1]), 0.73)

for (const storeId of ['a', 'b', 'c', 'd', 'hub']) {
  const total = templateEntries(storeId).reduce((sum, entry) => sum + entry.preKg, 0)
  assert.ok(total >= 25 && total <= 40, `${storeId} totals ${total} kg`)
}

const duration = demoDurationMs()
assert.ok(duration >= 60_000 && duration <= 120_000, `demo is ${duration}ms`)

const story = DEMO.map((step) => step.caption).join('\n')
for (const phrase of ['Toyonaka store', '30', '40', 'Ginger pork', 'sells out', 'Amagasaki store', 'Takatsuki store', '22:00', '07:30']) {
  assert.ok(story.includes(phrase), phrase)
}

const closed = placeOrder(createEngine(), { buyerId: 'factory', recipeId: 'curry', meals: 30 })
assert.equal(closed.ok, false)

const badDate = preRegister(createEngine(), {
  storeId: 'a',
  group: 'bread',
  itemName: 'Shokupan',
  preKg: 2,
  expiry: '2026-12-13',
})
assert.equal(badDate.ok, false)
if (!badDate.ok) assert.equal(badDate.error, 'Use-by date must be tomorrow or later')

const afterA = engineAt('store-a')
assert.equal(afterA.lots.length, 10)
assert.ok(meals(afterA, 'curry') >= 10)
assert.equal(meals(afterA, 'risotto'), 0)
assert.equal(cardStatus(afterA, 'risotto', 0), 'waiting')

const afterC = engineAt('store-c')
assert.equal(meals(afterC, 'risotto'), 30)
assert.match(afterC.banner ?? '', /New:/)
assert.match(afterC.banner ?? '', /Tomato risotto/)
assert.ok(meals(afterC, 'curry') >= 30)
assert.ok(meals(afterC, 'ginger') >= 40)

const beforeOrders = engineAt('before-orders')
const afterCurry = engineAt('after-curry')
const afterGinger = engineAt('after-ginger')
const nikujaga = [meals(beforeOrders, 'nikujaga'), meals(afterCurry, 'nikujaga'), meals(afterGinger, 'nikujaga')]
assert.ok(nikujaga[0] > nikujaga[1] && nikujaga[1] >= nikujaga[2], `nikujaga ${nikujaga.join(' -> ')}`)

const curry = afterCurry.orders.find((order) => order.recipeId === 'curry')
assert.equal(curry?.meals, 50)
assert.equal(curry?.status, 'held')
assert.equal(curry?.paymentStatus, 'authorized')
assert.ok(afterCurry.feed.some((item) => item.text === 'Kansai Precision ordered 50 × Curry'))

const ginger = afterGinger.orders.find((order) => order.recipeId === 'ginger')
assert.ok(ginger)
assert.equal(ginger.meals, 40)
assert.equal(grams(afterGinger, ginger, 'b', 'cabbage'), 1600)
assert.ok(afterGinger.feed.some((item) => item.text === 'Baseball Club ordered 40 × Ginger pork'))

const soldOut = engineAt('sold-out')
const dorm = soldOut.orders.find((order) => order.buyerId === 'dorm')
assert.equal(dorm?.meals, 30)
assert.equal(meals(soldOut, 'risotto'), 0)
assert.equal(cardStatus(soldOut, 'risotto', 0), 'soldout')

const back = engineAt('back')
assert.ok(meals(back, 'risotto') >= 10)
assert.match(back.banner ?? '', /Back:/)
assert.match(back.banner ?? '', /Tomato risotto/)

const closing = engineAt('closing')
const gingerAfter = closing.orders.find((order) => order.recipeId === 'ginger')
assert.ok(gingerAfter)
assert.equal(gingerAfter.status, 'held')
assert.equal(grams(closing, gingerAfter, 'b', 'cabbage'), 1000)
assert.equal(grams(closing, gingerAfter, 'c', 'cabbage'), 600)
assert.equal(
  closing.orders.every((order) => order.status !== 'cancelled'),
  true,
)
assert.match(closing.banner ?? '', /600 g from Takatsuki store/)
const cabbage = closing.lots.find((lot) => lot.storeId === 'b' && lot.group === 'cabbage')
assert.equal(cabbage?.confirmedKg, 1)
const forecast = ratioSeries(closing, 'b', 'cabbage')
assert.equal(Math.round(forecast.previousP10 * 100), 78)
assert.equal(Math.round(forecast.p10 * 100), 72)

const cutoff = engineAt('cutoff')
assert.equal(cutoff.cutOffApplied, true)
assert.equal(cutoff.orders.find((order) => order.recipeId === 'curry')?.status, 'confirmed')
assert.equal(cutoff.orders.find((order) => order.recipeId === 'curry')?.paymentStatus, 'captured')
assert.equal(cutoff.temps?.length, 5)
assert.equal(cutoff.temps?.every((reading) => !tempIsHigh(reading.celsius) && reading.celsius >= 3 && reading.celsius <= 8), true)
assert.ok(impactStats(cutoff).recyclerKg > 0)
assert.equal(kitchenPlan(cutoff).length, 3)

const delivered = engineAfter(DEMO.length - 1)
assert.equal(
  delivered.orders.every((order) => order.status === 'delivered'),
  true,
)
const stats = impactStats(delivered)
assert.equal(stats.mealsSold, 120)
assert.equal(stats.grossYen, 47_600)
assert.equal(stats.yamabukiYen, 34_748)
assert.equal(stats.platformYen, 12_852)
assert.equal(stats.incinerationYen, Math.round(stats.kgRescued * 95))

let state = applyClock(createEngine(), '18:30')
const registered = preRegister(state, {
  storeId: 'a',
  group: 'bread',
  itemName: 'Shokupan',
  preKg: 2,
  expiry: '2026-12-16',
})
assert.equal(registered.ok, true)
if (registered.ok) {
  state = registered.state
  assert.equal(meals(state, 'toast'), 10)
  const placed = placeOrder(state, { buyerId: 'office', recipeId: 'toast', meals: 10 })
  assert.equal(placed.ok, true)
  if (placed.ok) {
    const confirmed = confirmLot(applyClock(placed.state, '21:00'), placed.state.lots[0].id, 0.1)
    assert.equal(confirmed.ok, true)
    if (confirmed.ok) {
      assert.equal(confirmed.state.orders[0]?.status, 'cancelled')
      assert.equal(confirmed.state.orders[0]?.paymentStatus, 'released')
      assert.equal(
        confirmed.state.notices[0]?.text,
        'Sorry, not enough ingredients tonight. Your card was not charged.',
      )
    }
  }
}

const odd = placeOrder(applyClock(afterC, '18:30'), { buyerId: 'factory', recipeId: 'curry', meals: 15 })
assert.equal(odd.ok, false)

console.log(`yoake engine ok (${duration / 1000}s demo, nikujaga ${nikujaga.join(' → ')})`)
