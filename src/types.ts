export type Group =
  | 'potato'
  | 'onion'
  | 'carrot'
  | 'cabbage'
  | 'leafy'
  | 'tomato'
  | 'chicken'
  | 'pork'
  | 'salmon'
  | 'bread'

export type ClockId =
  | '16:00'
  | '18:30'
  | '19:30'
  | '20:00'
  | '21:00'
  | '22:00'
  | '04:00'
  | '07:30'

export type Role = 'store' | 'buyer' | 'kitchen' | 'driver' | 'impact'

export type OrderStatus = 'held' | 'confirmed' | 'cancelled' | 'cooked' | 'delivered'
export type PaymentStatus = 'authorized' | 'captured' | 'released'
export type BuyerType = 'factory' | 'club' | 'dorm' | 'office'

export interface Store {
  id: string
  name: string
  shortName: string
  isHub: boolean
  address: string
}

export interface SurplusLot {
  id: string
  storeId: string
  group: Group
  itemName: string
  preKg: number
  confirmedKg: number | null
  expiry: string
  reservedG: number
  sku?: string
  photo?: string
  /** How the expiry was captured: scanned from the shelf label, or typed. */
  expirySource?: 'label' | 'manual'
  /** Kitchen-weighed kg on receipt (verification). */
  receivedKg?: number
}

export interface Recipe {
  id: string
  name: string
  shortName: string
  priceYen: number
  needs: { group: Group; grams: number }[]
  pantry: string[]
  allergens: string[]
  contains: string[]
  steps: string[]
}

export interface Buyer {
  id: string
  name: string
  shortName: string
  type: BuyerType
  dropAddress: string
}

export interface Order {
  id: string
  buyerId: string
  recipeId: string
  meals: number
  fulfilment?: 'delivery' | 'pickup'
  payment?: 'card' | 'invoice'
  status: OrderStatus
  paymentStatus: PaymentStatus
  createdAt: string
  allocations: { lotId: string; grams: number }[]
}

export interface HistoryDay {
  preKg: number
  confirmedKg: number
}

export type History = Record<string, HistoryDay[]>

export interface Notice {
  id: string
  buyerId: string | null
  kind: 'realloc' | 'cancel'
  text: string
}

export interface FeedItem {
  id: string
  text: string
}

export interface TempReading {
  storeId: string
  celsius: number
}

export interface Timeline {
  /** Night minute at anchorReal (minutes from Sunday 00:00). */
  anchorMinute: number
  anchorReal: number
  /** Simulated minutes per real minute. 0 = paused. */
  speed: number
}

export interface Tick {
  id: number
  clock: string
  text: string
  meals: Record<string, number>
  grams: Record<string, number>
}

export interface Handover {
  method: 'driver' | 'truck'
  slot: string
  crates: number
  chilled: number
  staff: string
  code: string
  kg: number
}

export interface EngineState {
  handovers?: Record<string, Handover>
  /** Driver app progress per stop id: 'arrived' or 'done'. */
  driverLog?: Record<string, 'arrived' | 'done'>
  timeline: Timeline
  ticks: Tick[]
  clock: ClockId
  lots: SurplusLot[]
  orders: Order[]
  history: History
  loggedKeys: string[]
  everOpen: string[]
  highlightIds: string[]
  banner: string | null
  notices: Notice[]
  feed: FeedItem[]
  cutOffApplied: boolean
  cookedApplied: boolean
  deliveredApplied: boolean
  temps: TempReading[] | null
  seq: number
}

export interface RegisterInput {
  storeId: string
  group: Group
  itemName: string
  preKg: number
  expiry: string
  sku?: string
  photo?: string
  expirySource?: 'label' | 'manual'
}
