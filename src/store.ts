import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { recipeById } from './data'
import { DEMO } from './demo'
import { applyClock, placeOrders, preRegister, preRegisterMany, confirmLot, rawMeals, shownMeals } from './engine'
import { createEngine } from './engine'
import type { ClockId, EngineState, Group, RegisterInput, Role } from './types'

export interface ScheduledLine extends RegisterInput {
  date: string
  slot: string
}

export interface CartLine {
  recipeId: string
  meals: number
}

interface Data {
  engine: EngineState
  role: Role
  selectedStoreId: string
  selectedBuyerId: string
  cart: CartLine[]
  buyerPanel: 'menu' | 'cart' | 'orders'
  cardNumber: string
  cardExpiry: string
  cardName: string
  formError: string | null
  demoCaption: string | null
  demoRunning: boolean
  demoRunId: number
  demoIndex: number
  chartStoreId: string
  chartGroup: Group
  scheduled: ScheduledLine[]
}

interface Actions {
  registerMany: (entries: RegisterInput[]) => string | null
  schedule: (lines: ScheduledLine[]) => void
  setRole: (role: Role) => void
  setClock: (clock: ClockId) => void
  setSelectedStore: (storeId: string) => void
  setSelectedBuyer: (buyerId: string) => void
  setBuyerPanel: (panel: Data['buyerPanel']) => void
  setCard: (patch: Partial<Pick<Data, 'cardNumber' | 'cardExpiry' | 'cardName'>>) => void
  setChart: (storeId: string, group: Group) => void
  addToCart: (recipeId: string, meals: number) => void
  setCartMeals: (recipeId: string, meals: number) => void
  registerLot: (input: RegisterInput) => string | null
  confirmKg: (lotId: string, confirmedKg: number) => string | null
  checkout: () => void
  reset: () => void
  runDemo: () => Promise<void>
}

export type AppState = Data & Actions

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function isRole(value: string | null): value is Role {
  return value === 'store' || value === 'buyer' || value === 'kitchen' || value === 'impact'
}

export function roleFromUrl(): Role | null {
  if (typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get('role')
  return isRole(value) ? value : null
}

function writeRole(role: Role) {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  url.searchParams.set('role', role)
  window.history.replaceState(null, '', url)
}

function blank(demoRunId: number): Data {
  return {
    engine: createEngine(),
    role: 'store',
    selectedStoreId: 'a',
    selectedBuyerId: 'factory',
    cart: [],
    buyerPanel: 'menu',
    cardNumber: '4242 4242 4242 4242',
    cardExpiry: '12/28',
    cardName: 'Yamabuki Buyer',
    formError: null,
    demoCaption: null,
    demoRunning: false,
    demoRunId,
    demoIndex: 0,
    chartStoreId: 'b',
    chartGroup: 'cabbage',
    scheduled: [],
  }
}

let localEpoch = 1
let hydrated = false
let applying = false
let synced = false

export function markReady() {
  hydrated = true
}

export function startSync() {
  if (synced || typeof BroadcastChannel === 'undefined') return
  synced = true
  const channel = new BroadcastChannel('yoake-kitchen')
  channel.onmessage = (event: MessageEvent) => {
    const data = event.data as {
      kind?: string
      demoRunId?: number
      engine?: EngineState
      demoCaption?: string | null
      demoRunning?: boolean
      demoIndex?: number
    }
    if (data.kind !== 'yoake' || !data.engine || data.demoRunId == null) return
    applying = true
    localEpoch = data.demoRunId
    useApp.setState({
      engine: data.engine,
      demoCaption: data.demoCaption ?? null,
      demoRunning: Boolean(data.demoRunning),
      demoRunId: data.demoRunId,
      demoIndex: data.demoIndex ?? 0,
    })
    applying = false
  }
  useApp.subscribe((state) => {
    if (!hydrated || applying) return
    channel.postMessage({
      kind: 'yoake',
      demoRunId: state.demoRunId,
      engine: state.engine,
      demoCaption: state.demoCaption,
      demoRunning: state.demoRunning,
      demoIndex: state.demoIndex,
    })
  })
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...blank(1),
      role: roleFromUrl() ?? 'store',
      setRole: (role) => {
        writeRole(role)
        set({ role, demoCaption: get().demoRunning ? get().demoCaption : null })
      },
      setClock: (clock) => {
        if (get().demoRunning) return
        set({ engine: applyClock(get().engine, clock), demoCaption: null })
      },
      setSelectedStore: (storeId) => set({ selectedStoreId: storeId }),
      setSelectedBuyer: (buyerId) => set({ selectedBuyerId: buyerId, cart: [], buyerPanel: 'menu', formError: null }),
      setBuyerPanel: (panel) => set({ buyerPanel: panel, formError: null }),
      setCard: (patch) => set(patch),
      setChart: (storeId, group) => set({ chartStoreId: storeId, chartGroup: group }),
      addToCart: (recipeId, meals) => {
        const recipe = recipeById(recipeId)
        if (!recipe) return
        const shown = shownMeals(rawMeals(get().engine, recipeId))
        const existing = get().cart.find((line) => line.recipeId === recipeId)?.meals ?? 0
        const next = existing + meals
        if (next > shown) {
          set({ formError: `Only ${shown} meals left for ${recipe.name}.` })
          return
        }
        const cart = existing
          ? get().cart.map((line) => (line.recipeId === recipeId ? { ...line, meals: next } : line))
          : [...get().cart, { recipeId, meals }]
        set({ cart, buyerPanel: 'cart', formError: null })
      },
      setCartMeals: (recipeId, meals) => {
        if (meals <= 0) {
          set({ cart: get().cart.filter((line) => line.recipeId !== recipeId) })
          return
        }
        set({ cart: get().cart.map((line) => (line.recipeId === recipeId ? { ...line, meals } : line)) })
      },
      registerLot: (input) => {
        const result = preRegister(get().engine, input)
        if (!result.ok) return result.error
        set({ engine: result.state })
        return null
      },
      registerMany: (entries) => {
        const result = preRegisterMany(get().engine, entries)
        if (!result.ok) return result.error
        set({ engine: result.state })
        return null
      },
      schedule: (lines) => set({ scheduled: [...get().scheduled, ...lines] }),
      confirmKg: (lotId, confirmedKg) => {
        const result = confirmLot(get().engine, lotId, confirmedKg)
        if (!result.ok) return result.error
        set({ engine: result.state })
        return null
      },
      checkout: () => {
        if (!get().cardNumber.trim()) {
          set({ formError: 'Enter a card number.' })
          return
        }
        const result = placeOrders(
          get().engine,
          get().cart.map((line) => ({ ...line, buyerId: get().selectedBuyerId })),
        )
        if (!result.ok) {
          set({ formError: result.error })
          return
        }
        set({ engine: result.state, cart: [], buyerPanel: 'orders', formError: null })
      },
      reset: () => {
        localEpoch += 1
        writeRole('store')
        set(blank(localEpoch))
      },
      runDemo: async () => {
        localEpoch += 1
        const epoch = localEpoch
        set({ ...blank(epoch), demoRunning: true, demoCaption: 'Starting the night…', demoIndex: 0 })
        writeRole('store')
        for (let index = 0; index < DEMO.length; index += 1) {
          if (localEpoch !== epoch) return
          const step = DEMO[index]
          let engine: EngineState
          try {
            engine = step.apply(get().engine)
          } catch (error) {
            set({
              demoRunning: false,
              demoCaption: error instanceof Error ? error.message : 'Demo stopped',
            })
            return
          }
          if (localEpoch !== epoch) return
          writeRole(step.role)
          set({
            engine,
            role: step.role,
            selectedStoreId: step.storeId ?? get().selectedStoreId,
            selectedBuyerId: step.buyerId ?? get().selectedBuyerId,
            buyerPanel: step.buyerPanel ?? 'menu',
            cart: step.cart ?? [],
            chartStoreId: step.chartStoreId ?? get().chartStoreId,
            chartGroup: step.chartGroup ?? get().chartGroup,
            demoCaption: step.caption,
            demoRunning: true,
            demoIndex: index + 1,
            demoRunId: epoch,
            formError: null,
          })
          await sleep(step.ms)
        }
        if (localEpoch === epoch) set({ demoRunning: false })
      },
    }),
    {
      name: 'yoake-kitchen-v2',
      skipHydration: true,
      partialize: (state) => ({
        engine: state.engine,
        role: state.role,
        selectedStoreId: state.selectedStoreId,
        selectedBuyerId: state.selectedBuyerId,
        cart: state.cart,
        buyerPanel: state.buyerPanel,
        cardNumber: state.cardNumber,
        cardExpiry: state.cardExpiry,
        cardName: state.cardName,
        chartStoreId: state.chartStoreId,
        chartGroup: state.chartGroup,
        scheduled: state.scheduled,
        demoRunId: state.demoRunId,
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<Data>
        return {
          ...current,
          ...saved,
          role: roleFromUrl() ?? saved.role ?? current.role,
          demoRunning: false,
          demoCaption: null,
          demoIndex: 0,
          formError: null,
        }
      },
    },
  ),
)
