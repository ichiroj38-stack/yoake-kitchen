import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { recipeById } from './data'
import { alignToPhase, needsPhase, nowMinute, withMinute } from './time'
import { DEMO } from './demo'
import { applyClock, placeOrders, preRegister, preRegisterMany, confirmLot, rawMeals, shownMeals, type Result } from './engine'
import { createEngine } from './engine'
import type { ClockId, EngineState, Group, Handover, RegisterInput, Role } from './types'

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
  formError: string | null
  demoCaption: string | null
  demoRunning: boolean
  demoRunId: number
  demoIndex: number
  chartStoreId: string
  chartGroup: Group
  scheduled: ScheduledLine[]
  fulfilment: 'delivery' | 'pickup'
  payment: 'card' | 'invoice'
  live: 'connecting' | 'live' | 'local'
  syncNote: string | null
  /** The buyer just placed an order: show the confirmation on the Orders tab. */
  justPlaced: boolean
}

interface Actions {
  markStop: (stopId: string, status: 'arrived' | 'done') => void
  setCheckout: (patch: Partial<Pick<Data, 'fulfilment' | 'payment'>>) => void
  setTime: (minute: number, speed?: number) => void
  driveClock: () => void
  registerMany: (entries: RegisterInput[], handover?: Handover) => string | null
  schedule: (lines: ScheduledLine[]) => void
  setRole: (role: Role) => void
  setClock: (clock: ClockId) => void
  setSelectedStore: (storeId: string) => void
  setSelectedBuyer: (buyerId: string) => void
  setBuyerPanel: (panel: Data['buyerPanel']) => void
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
  return value === 'store' || value === 'buyer' || value === 'kitchen' || value === 'driver' || value === 'impact'
}

export function roleFromUrl(): Role | null {
  if (typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get('role')
  return isRole(value) ? value : null
}

function blank(demoRunId: number): Data {
  return {
    engine: createEngine(),
    role: 'store',
    selectedStoreId: 'a',
    selectedBuyerId: 'factory',
    cart: [],
    buyerPanel: 'menu',
    formError: null,
    demoCaption: null,
    demoRunning: false,
    demoRunId,
    demoIndex: 0,
    chartStoreId: 'b',
    chartGroup: 'cabbage',
    scheduled: [],
    fulfilment: 'delivery',
    payment: 'card',
    live: 'connecting',
    syncNote: null,
    justPlaced: false,
  }
}

/* ---------- Shared state on the server (Cloudflare Durable Object) ---------- */

type Step = (engine: EngineState) => Result

export const appPath = typeof window === 'undefined' ? '/' : window.location.pathname.replace(/\/+$/, '') || '/'
export const isJudge = appPath === '/order'

/**
 * Presenter mode: only the presenter's laptop can run the demo, reset the night or move the clock.
 * Open "/?host=1" once on that laptop (it is remembered there); "/?host=0" turns it off.
 * This keeps judges from resetting the shared night by accident; it is not a security boundary.
 */
export const isHost = (() => {
  if (typeof window === 'undefined') return false
  const flag = new URLSearchParams(window.location.search).get('host')
  try {
    if (flag === '1') window.localStorage.setItem('yoake-host', '1')
    if (flag === '0') window.localStorage.removeItem('yoake-host')
    return window.localStorage.getItem('yoake-host') === '1'
  } catch {
    return flag === '1'
  }
})()

let serverVersion = 0
let online = false
let pending = 0
let chain: Promise<void> = Promise.resolve()

function adopt(engine: EngineState) {
  applying = true
  useApp.setState({ engine })
  applying = false
}

async function pushWithRetry(step: Step) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const res = await fetch('/api/state', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ baseVersion: serverVersion, state: useApp.getState().engine }),
    })
    if (res.ok) {
      serverVersion = (await res.json()).version
      return
    }
    if (res.status !== 409) throw new Error(`Sync failed (${res.status})`)
    // Someone else changed the night first: redo this action on their state.
    const current = (await res.json()) as { version: number; state: EngineState | null }
    serverVersion = current.version
    const base = current.state ?? useApp.getState().engine
    const redo = step(base)
    if (!redo.ok) {
      adopt(base)
      useApp.setState({ syncNote: `Not saved — someone got there first: ${redo.error}`, formError: redo.error })
      return
    }
    adopt(redo.state)
  }
}

/** Apply an action locally right away, then save it to the shared night. */
function commit(step: Step): string | null {
  const result = step(useApp.getState().engine)
  if (!result.ok) return result.error
  useApp.setState({ engine: result.state, syncNote: null })
  if (online) {
    pending += 1
    chain = chain
      .then(() => pushWithRetry(step))
      .catch(() => {
        useApp.setState({ live: 'local', syncNote: 'Lost connection. Working on this device only.' })
      })
      .finally(() => {
        pending -= 1
      })
  }
  return null
}

const force = (engine: EngineState): Step => () => ({ ok: true, state: engine })

async function pull() {
  try {
    const res = await fetch('/api/state', { cache: 'no-store' })
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error('no api')
    const data = (await res.json()) as { version: number; state: EngineState | null }
    if (!online) {
      online = true
      useApp.setState({ live: 'live' })
      if (!data.state) {
        // First visitor of the night seeds the shared state.
        serverVersion = data.version
        commit(force(useApp.getState().engine))
        return
      }
    }
    if (pending === 0 && data.version !== serverVersion && data.state) {
      serverVersion = data.version
      adopt(data.state)
    }
  } catch {
    if (!online) useApp.setState({ live: 'local' })
  }
}

export function startLive() {
  void pull()
  setInterval(() => void pull(), 1500)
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
  useApp.subscribe((state, prev) => {
    if (!hydrated || applying) return
    if (state.engine === prev.engine && state.demoCaption === prev.demoCaption && state.demoRunning === prev.demoRunning) return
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
      role: isJudge ? 'buyer' : roleFromUrl() ?? 'store',
      setRole: (role) => {
        set({ role, demoCaption: get().demoRunning ? get().demoCaption : null })
      },
      setTime: (minute, speed) => {
        if (get().demoRunning) return
        commit((engine) => {
          const moved = withMinute(engine, Math.max(minute, nowMinute(engine) - 0.01), speed)
          const target = needsPhase(moved, nowMinute(moved))
          return { ok: true, state: target ? applyClock(moved, target) : moved }
        })
      },
      driveClock: () => {
        if (get().demoRunning) return
        const engine = get().engine
        if (!needsPhase(engine, nowMinute(engine))) return
        commit((current) => {
          const target = needsPhase(current, nowMinute(current))
          return { ok: true, state: target ? applyClock(current, target) : current }
        })
      },
      setClock: (clock) => {
        if (get().demoRunning) return
        commit((engine) => ({ ok: true, state: applyClock(engine, clock) }))
        set({ demoCaption: null })
      },
      setSelectedStore: (storeId) => set({ selectedStoreId: storeId }),
      setSelectedBuyer: (buyerId) => set({ selectedBuyerId: buyerId, cart: [], buyerPanel: 'menu', formError: null, justPlaced: false }),
      setBuyerPanel: (panel) => set({ buyerPanel: panel, formError: null, justPlaced: false }),
      setCheckout: (patch) => set(patch),
      markStop: (stopId, status) => {
        commit((engine) => ({ ok: true, state: { ...engine, driverLog: { ...(engine.driverLog ?? {}), [stopId]: status } } }))
      },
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
        set({ cart, formError: null })
      },
      setCartMeals: (recipeId, meals) => {
        if (meals <= 0) {
          set({ cart: get().cart.filter((line) => line.recipeId !== recipeId) })
          return
        }
        set({ cart: get().cart.map((line) => (line.recipeId === recipeId ? { ...line, meals } : line)) })
      },
      registerLot: (input) => commit((engine) => preRegister(engine, input)),
      registerMany: (entries, handover) =>
        commit((engine) => {
          const result = preRegisterMany(engine, entries)
          if (!result.ok || !handover) return result
          const storeId = entries[0].storeId
          const previous = result.state.handovers?.[storeId]
          const merged = previous ? { ...handover, kg: Math.round((previous.kg + handover.kg) * 10) / 10, code: previous.code } : handover
          return { ok: true, state: { ...result.state, handovers: { ...(result.state.handovers ?? {}), [storeId]: merged } } }
        }),
      schedule: (lines) => set({ scheduled: [...get().scheduled, ...lines] }),
      confirmKg: (lotId, confirmedKg) => commit((engine) => confirmLot(engine, lotId, confirmedKg)),
      checkout: () => {
        const lines = get().cart.map((line) => ({
          ...line,
          buyerId: get().selectedBuyerId,
          fulfilment: get().fulfilment,
          payment: get().payment,
        }))
        const error = commit((engine) => placeOrders(engine, lines))
        if (error) {
          set({ formError: error })
          return
        }
        set({ cart: [], buyerPanel: 'orders', formError: null, justPlaced: true })
      },
      reset: () => {
        localEpoch += 1
        const fresh = blank(localEpoch)
        set({ ...fresh, live: get().live, scheduled: [] })
        commit(force(fresh.engine))
      },
      runDemo: async () => {
        localEpoch += 1
        const epoch = localEpoch
        const fresh = blank(epoch)
        set({ ...fresh, live: get().live, demoRunning: true, demoCaption: 'Starting the night…', demoIndex: 0 })
        commit(force(fresh.engine))
        for (let index = 0; index < DEMO.length; index += 1) {
          if (localEpoch !== epoch) return
          const step = DEMO[index]
          let engine: EngineState
          try {
            engine = alignToPhase(step.apply(get().engine))
          } catch (error) {
            set({
              demoRunning: false,
              demoCaption: error instanceof Error ? error.message : 'Demo stopped',
            })
            return
          }
          if (localEpoch !== epoch) return
          commit(force(engine))
          set({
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
          role: isJudge ? 'buyer' : roleFromUrl() ?? saved.role ?? current.role,
          live: 'connecting',
          syncNote: null,
          demoRunning: false,
          demoCaption: null,
          demoIndex: 0,
          formError: null,
        }
      },
    },
  ),
)
