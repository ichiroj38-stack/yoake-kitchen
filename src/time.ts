import { clockRank } from './data'
import type { ClockId, EngineState, Role, Timeline } from './types'

/* The night runs on minutes counted from Sunday 00:00.
   16:00 = 960, midnight = 1440, Monday 07:30 = 1890. */

export const START_MINUTE = 960

export const MILESTONES = [
  { minute: 960, short: '16:00', label: 'Stores register' },
  { minute: 1020, short: '17:00', label: 'Orders open' },
  { minute: 1260, short: '21:00', label: 'Registration closes' },
  { minute: 1320, short: '22:00', label: 'Orders close' },
  { minute: 1380, short: '23:00', label: 'Cooking starts' },
  { minute: 1680, short: '04:00', label: 'Cooking done' },
  { minute: 1770, short: '05:30', label: 'Delivery' },
  { minute: 1890, short: '07:30', label: 'Delivered' },
]

const CLOCK_MINUTE: Record<ClockId, number> = {
  '16:00': 960,
  '18:30': 1110,
  '19:30': 1170,
  '20:00': 1200,
  '21:00': 1260,
  '22:00': 1320,
  '04:00': 1680,
  '07:30': 1890,
}

export function minuteOfClock(clock: ClockId) {
  return CLOCK_MINUTE[clock]
}

/** Which engine phase a minute belongs to. Orders open at 17:00 (engine phase id '18:30'). */
export function phaseFor(minute: number): ClockId {
  if (minute < 1020) return '16:00'
  if (minute < 1260) return '18:30'
  if (minute < 1320) return '21:00'
  if (minute < 1680) return '22:00'
  if (minute < 1890) return '04:00'
  return '07:30'
}

export function defaultTimeline(): Timeline {
  return { anchorMinute: START_MINUTE, anchorReal: 0, speed: 0 }
}

export function nowMinute(engine: EngineState, realNow = Date.now()) {
  // Older saved nights have no timeline: fall back to the phase's clock time.
  if (!engine.timeline) return CLOCK_MINUTE[engine.clock] ?? START_MINUTE
  const t = engine.timeline
  const base = t.anchorMinute
  if (!t.speed) return base
  return Math.min(1890, base + ((realNow - t.anchorReal) / 1000) * (t.speed / 60))
}

export function fmtMinute(minute: number) {
  const m = Math.floor(minute) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function dayOf(minute: number) {
  return minute >= 1440 ? 'Mon 14 Dec' : 'Sun 13 Dec'
}

export function fmtLeft(minutes: number) {
  const m = Math.max(0, Math.ceil(minutes))
  if (m >= 60) return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
  return `${m} min`
}

export interface Countdown {
  headline: string
  left: number | null
  tone: 'go' | 'soon' | 'done'
}

function cd(headline: string, target: number | null, now: number): Countdown {
  const left = target == null ? null : target - now
  return { headline, left, tone: left == null ? 'done' : left <= 30 ? 'soon' : 'go' }
}

/** What each app shows under the clock: the next deadline that matters to that person. */
export function countdownFor(role: Role, now: number): Countdown {
  if (role === 'store') {
    if (now < 1260) return cd('Registration closes', 1260, now)
    if (now < 1320) return cd('Closing: weigh and confirm', 1320, now)
    if (now < 1380) return cd('Driver collects surplus', 1380, now)
    return cd('Done for tonight · collected', null, now)
  }
  if (role === 'buyer') {
    if (now < 1020) return cd('Orders open', 1020, now)
    if (now < 1320) return cd('Orders close', 1320, now)
    if (now < 1770) return cd('Cooking · delivery starts', 1770, now)
    if (now < 1890) return cd('On the way · arrives by', 1890, now)
    return cd('Delivered', null, now)
  }
  if (role === 'driver') {
    if (now < 1260) return cd('Pickup run starts', 1260, now)
    if (now < 1380) return cd('Last pickup due', 1380, now)
    if (now < 1770) return cd('Delivery run starts', 1770, now)
    if (now < 1890) return cd('Last drop due', 1890, now)
    return cd('Shift done', null, now)
  }
  if (now < 1320) return cd('Orders lock', 1320, now)
  if (now < 1380) return cd('Ingredients arriving · cooking starts', 1380, now)
  if (now < 1680) return cd('Cooking · finish by', 1680, now)
  if (now < 1770) return cd('Packing · drivers leave', 1770, now)
  if (now < 1890) return cd('Delivering', 1890, now)
  return cd('Kitchen handed back', null, now)
}

/** Move the night clock to a minute (keeps play speed) and apply any phase it crosses. */
export function withMinute(engine: EngineState, minute: number, speed?: number): EngineState {
  return {
    ...engine,
    timeline: { anchorMinute: minute, anchorReal: Date.now(), speed: speed ?? engine.timeline?.speed ?? 0 },
  }
}

/** Keep the clock face in step after the scripted demo jumps a phase. */
export function alignToPhase(engine: EngineState): EngineState {
  const target = minuteOfClock(engine.clock)
  if (nowMinute(engine) >= target) return engine
  return withMinute(engine, target, 0)
}

export function needsPhase(engine: EngineState, minute: number) {
  const target = phaseFor(minute)
  return clockRank(target) > clockRank(engine.clock) ? target : null
}
