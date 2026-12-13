import { recipeById, templateEntries } from './data'
import {
  applyClock,
  confirmLot,
  createEngine,
  placeOrder,
  preRegisterMany,
  rawMeals,
  shownMeals,
  type Result,
} from './engine'
import type { EngineState, Group, Role } from './types'
import { withMinute } from './time'

export interface DemoStep {
  caption: string
  /** Japanese subtitle for the video. */
  ja: string
  /** What the person on that phone just tapped, shown as a tap bubble inside the phone. */
  action?: string
  kitchenTab?: 'plan' | 'prep' | 'checkin' | 'dispatch'
  storeTab?: 'add' | 'sent'
  ms: number
  role: Role
  storeId?: string
  buyerId?: string
  buyerPanel?: 'menu' | 'cart' | 'orders'
  cart?: { recipeId: string; meals: number }[]
  chartStoreId?: string
  chartGroup?: Group
  apply: (engine: EngineState) => EngineState
}

function must(result: Result): EngineState {
  if (!result.ok) throw new Error(result.error)
  return result.state
}

const DEMO_HANDOVER: Record<string, { method: 'driver' | 'truck'; slot: string; code: string }> = {
  a: { method: 'driver', slot: '21:00–21:30', code: '4821' },
  b: { method: 'truck', slot: '21:30–22:00', code: '3307' },
  c: { method: 'driver', slot: '22:00–22:30', code: '9154' },
  d: { method: 'driver', slot: '22:30–23:00', code: '2668' },
}

export function preRegisterStore(state: EngineState, storeId: string) {
  const entries = templateEntries(storeId)
  const next = must(preRegisterMany(state, entries))
  const plan = DEMO_HANDOVER[storeId]
  if (!plan) return next
  const kg = Math.round(entries.reduce((sum, entry) => sum + entry.preKg, 0) * 10) / 10
  const chilled = Math.ceil(entries.filter((e) => ['chicken', 'pork', 'salmon'].includes(e.group)).reduce((sum, e) => sum + e.preKg, 0) / 8)
  const crates = chilled + Math.ceil(entries.filter((e) => !['chicken', 'pork', 'salmon'].includes(e.group)).reduce((sum, e) => sum + e.preKg, 0) / 8)
  return { ...next, handovers: { ...(next.handovers ?? {}), [storeId]: { ...plan, crates, chilled, staff: 'Night manager', kg } } }
}

function order(state: EngineState, buyerId: string, recipeId: string, meals: number) {
  return must(placeOrder(state, { buyerId, recipeId, meals }))
}

export function confirmNight(state: EngineState) {
  const timed = state.clock === '21:00' ? state : applyClock(state, '21:00')
  const cabbage = timed.lots.find((lot) => lot.storeId === 'b' && lot.group === 'cabbage')
  if (!cabbage) throw new Error('Suita store cabbage is not registered')
  let next = must(confirmLot(timed, cabbage.id, 1))
  const pending = next.lots.filter((lot) => lot.confirmedKg == null).map((lot) => ({ id: lot.id, preKg: lot.preKg }))
  for (const lot of pending) next = must(confirmLot(next, lot.id, lot.preKg))
  const text = next.notices
    .filter((notice) => notice.kind === 'realloc' || notice.kind === 'cancel')
    .map((notice) => notice.text)
    .join(' ')
  if (text) next = { ...next, banner: text }
  return next
}

function orderShown(state: EngineState, buyerId: string, recipeId: string) {
  const recipe = recipeById(recipeId)
  if (!recipe) throw new Error(`Missing recipe ${recipeId}`)
  const meals = shownMeals(rawMeals(state, recipe.id))
  if (meals < 10) throw new Error(`${recipe.name} is not available to order`)
  return order(state, buyerId, recipe.id, meals)
}

export const DEMO: DemoStep[] = [
  {
    caption: "16:00 — Store view: Toyonaka store logs tonight's surplus. The AI offers only 73% of it for sale, so we never oversell.",
    ja: '豊中店の店員が、今夜余りそうな食材を登録。',
    action: 'Tapped “Use my usual amounts” → “Confirm supply”',
    storeTab: 'sent',
    ms: 5500,
    role: 'store',
    storeId: 'a',
    apply: (engine) => preRegisterStore(applyClock(engine, '16:00'), 'a'),
  },
  {
    caption: 'The live menu updates instantly from the shared ingredient pool.',
    ja: '注文アプリに、作れる料理と食数がその場で出る。',
    ms: 4000,
    role: 'buyer',
    apply: (engine) => engine,
  },
  {
    caption: 'Suita store logs surplus. Shared potatoes, onions and chicken lift every recipe that uses them.',
    ja: '吹田店も登録。共通の食材が増え、食数が伸びる。',
    action: 'Tapped “Confirm supply” · 4 crates',
    storeTab: 'sent',
    ms: 5000,
    role: 'store',
    storeId: 'b',
    apply: (engine) => preRegisterStore(engine, 'b'),
  },
  {
    caption: 'Takatsuki store logs tomatoes. Tomato risotto unlocks once it reaches 10 portions.',
    ja: '高槻店の登録で、トマトリゾットが注文できるようになった。',
    action: 'Tapped “Confirm supply” · 3 crates',
    storeTab: 'sent',
    ms: 5500,
    role: 'store',
    storeId: 'c',
    apply: (engine) => preRegisterStore(engine, 'c'),
  },
  {
    caption: 'Dishes under 10 portions stay hidden. Nothing is discounted, nothing leaves the shelf early.',
    ja: '店の登録に合わせて、メニューがリアルタイムに増える。',
    ms: 3500,
    role: 'buyer',
    apply: (engine) => engine,
  },
  {
    caption: '18:30 — Buyer view: a factory orders 50 curries. Payment is held until the 22:00 cut-off.',
    ja: '工場の担当者がカレー50食をカートへ。支払いは22:00まで仮押さえ。',
    action: 'Tapped Curry → 50 meals → “Add to cart”',
    ms: 4000,
    role: 'buyer',
    buyerId: 'factory',
    buyerPanel: 'cart',
    cart: [{ recipeId: 'curry', meals: 50 }],
    apply: (engine) => applyClock(engine, '18:30'),
  },
  {
    caption: 'The platform locks those ingredients. Every recipe sharing chicken, potatoes or onions drops at once, and anything under 10 portions is hidden.',
    ja: '注文が入ると、材料を共有する肉じゃがの食数が減る。',
    action: 'Tapped “Place order”',
    ms: 4500,
    role: 'buyer',
    buyerId: 'factory',
    buyerPanel: 'orders',
    apply: (engine) => order(engine, 'factory', 'curry', 50),
  },
  {
    caption: 'A university baseball club orders 40 Ginger pork bowls.',
    ja: '野球部が生姜焼き40食を注文。',
    action: 'Tapped Ginger pork → 40 meals',
    ms: 3500,
    role: 'buyer',
    buyerId: 'club',
    buyerPanel: 'cart',
    cart: [{ recipeId: 'ginger', meals: 40 }],
    apply: (engine) => engine,
  },
  {
    caption: 'The pork is locked for the club. Every count on the menu is what is really left.',
    ja: '豚肉・じゃがいもを使う料理の食数が、さらに減る。',
    action: 'Tapped “Place order”',
    ms: 5000,
    role: 'buyer',
    buyerId: 'club',
    buyerPanel: 'menu',
    apply: (engine) => order(engine, 'club', 'ginger', 40),
  },
  {
    caption: '19:30 — A dorm orders Tomato risotto until it sells out.',
    ja: '寮がトマトリゾットを注文し、売り切れに。',
    action: 'Tapped Tomato risotto → “Order all 30”',
    ms: 5000,
    role: 'buyer',
    buyerId: 'dorm',
    buyerPanel: 'menu',
    apply: (engine) => orderShown(applyClock(engine, '19:30'), 'dorm', 'risotto'),
  },
  {
    caption: '20:00 — Amagasaki store logs surplus. Tomato risotto is back on the menu.',
    ja: '尼崎店の登録で、売り切れたリゾットが復活。',
    action: 'Tapped “Confirm supply” · 2 crates',
    storeTab: 'sent',
    ms: 5500,
    role: 'store',
    storeId: 'd',
    apply: (engine) => preRegisterStore(applyClock(engine, '20:00'), 'd'),
  },
  {
    caption: 'Sold out is not a dead end. Capacity is live.',
    ja: '売り切れでも終わりではない。食数は常に今の在庫から計算される。',
    ms: 3000,
    role: 'buyer',
    buyerId: 'dorm',
    apply: (engine) => engine,
  },
  {
    caption: "21:00 closing — Suita's cabbage comes in short. The engine reallocates from Takatsuki store automatically.",
    ja: '21:00の閉店時、吹田店のキャベツが足りず、高槻店の分に自動で振り替え。',
    action: 'Tapped “Confirm kg at closing”',
    storeTab: 'sent',
    ms: 6500,
    role: 'store',
    storeId: 'b',
    apply: (engine) => confirmNight(applyClock(engine, '21:00')),
  },
  {
    caption: '22:00 cut-off — Payments clear automatically, and the system prints the kitchen prep sheet and allergen labels.',
    ja: '22:00に注文締切。支払いが確定し、厨房の製造計画が固まる。',
    kitchenTab: 'plan',
    ms: 6000,
    role: 'kitchen',
    apply: (engine) => applyClock(engine, '22:00'),
  },
  {
    caption: '23:00 — Every crate is weighed. Amagasaki store is 14% short, so it is flagged and paid only for what arrived.',
    ja: '23:00 厨房で全店の箱を計量。尼崎店は申告より14%少なく、差分は支払われない。数をごまかしても得をしない仕組み。',
    action: 'Scanned crate labels and weighed 4 stores',
    ms: 6500,
    role: 'kitchen',
    kitchenTab: 'checkin',
    apply: (engine) => withMinute(engine, 1380, 0),
  },
  {
    caption: '01:30 — Three cooks, three batches, chilled below 10°C within 90 minutes.',
    ja: '01:30 調理中。3人で3品を順番に作り、90分以内に10℃以下まで冷ます。',
    action: 'Started batch 2 · Ginger pork 40',
    ms: 5000,
    role: 'kitchen',
    kitchenTab: 'plan',
    apply: (engine) => withMinute(engine, 1530, 0),
  },
  {
    caption: '05:30 — Packed per buyer, labelled, and loaded into the cold van.',
    ja: '05:30 注文ごとに箱詰めし、保冷車で出発。受け取り時は4桁のコードで確認。',
    action: 'Tapped “Van loaded” · 3 drops',
    ms: 5000,
    role: 'kitchen',
    kitchenTab: 'dispatch',
    apply: (engine) => withMinute(applyClock(engine, '04:00'), 1770, 0),
  },
  {
    caption: '07:30 — Delivered. Meals sold, revenue to Yamabuki, waste avoided.',
    ja: '07:30 配達完了。売れた食数・売上・減らせた廃棄が並ぶ。',
    ms: 6000,
    role: 'impact',
    chartStoreId: 'b',
    chartGroup: 'cabbage',
    apply: (engine) => applyClock(engine, '07:30'),
  },
]

export function demoDurationMs() {
  return DEMO.reduce((sum, step) => sum + step.ms, 0)
}

export function engineAfter(stepIndex: number) {
  let engine = createEngine()
  for (let index = 0; index <= stepIndex; index += 1) engine = DEMO[index].apply(engine)
  return engine
}
