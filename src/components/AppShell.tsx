import { useEffect, useState, type ReactNode } from 'react'
import { Icon } from './Icon'
import { DEMO } from '../demo'
import { isJudge, useApp } from '../store'
import { countdownFor, dayOf, fmtLeft, fmtMinute, nowMinute } from '../time'
import type { Role } from '../types'

export const embedded = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('embed')

/** Re-render every second and return the current night minute. */
export function useNow() {
  const engine = useApp((state) => state.engine)
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  return nowMinute(engine)
}

/** The scripted demo step currently on screen, or null outside the demo. */
export function useDemoStep() {
  const running = useApp((state) => state.demoRunning)
  const index = useApp((state) => state.demoIndex)
  return running && index > 0 ? DEMO[index - 1] : null
}

export const ACCENT: Record<Role, string> = {
  store: '#215c43',
  buyer: '#e15b2a',
  kitchen: '#141c2b',
  driver: '#2b4a7a',
  impact: '#d7a441',
}

export function AppShell({
  role,
  appName,
  top,
  tabs,
  active,
  onTab,
  children,
}: {
  role: Role
  appName: string
  top?: ReactNode
  tabs?: { id: string; label: string; icon: string; badge?: number }[]
  active?: string
  onTab?: (id: string) => void
  children: ReactNode
}) {
  const now = useNow()
  const live = useApp((state) => state.live)
  const syncNote = useApp((state) => state.syncNote)
  const countdown = countdownFor(role, now)
  const driveClock = useApp((state) => state.driveClock)
  const step = useDemoStep()
  const demoIndex = useApp((state) => state.demoIndex)
  const tap = embedded && step && step.role === role ? step.action : undefined
  // In the demo video, each new step starts at the top of the screen and can glide down to show the rest.
  useEffect(() => {
    if (!embedded || !step || step.role !== role) return
    window.scrollTo({ top: 0 })
    if (step.scroll !== 'bottom') return
    const id = window.setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 1400)
    return () => window.clearTimeout(id)
  }, [step, role])
  // Opened on its own (not inside the presenter page), a store or kitchen app keeps the night moving.
  useEffect(() => {
    if (!embedded && !isJudge) driveClock()
  }, [Math.floor(now), driveClock])

  return (
    <div className={`relative mx-auto flex min-h-dvh max-w-[440px] flex-col bg-cream ${embedded ? '' : 'sm:my-4 sm:min-h-[calc(100dvh-2rem)] sm:overflow-hidden sm:rounded-[28px] sm:shadow-xl'}`}>
      <header className="sticky top-0 z-30 border-b border-line bg-white px-4 pb-3 pt-3 text-ink">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 text-sm font-bold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: ACCENT[role] }} />{appName}</p>
          <span className="flex items-center gap-1.5 text-[11px] text-muted">
            <span className={`h-2 w-2 rounded-full ${live === 'live' ? 'live-dot bg-[#3ccf8e]' : 'bg-line'}`} />
            {live === 'live' ? 'Live' : live === 'connecting' ? 'Connecting' : 'Offline'}
          </span>
        </div>
        <div className="mt-2 flex items-end justify-between gap-3">
          <div>
            <p className="font-display text-4xl leading-none tabular-nums">{fmtMinute(now)}</p>
            <p className="mt-1 text-[11px] text-muted">{dayOf(now)}</p>
          </div>
          <div className={`rounded-2xl px-3 py-1.5 text-right ${countdown.tone === 'soon' ? 'bg-gold text-black' : 'bg-cream'}`}>
            <p className="text-[11px] leading-tight opacity-90">{countdown.headline}</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {countdown.left == null ? '—' : `in ${fmtLeft(countdown.left)}`}
            </p>
          </div>
        </div>
        {top}
        {syncNote && <p className="mt-2 text-xs text-gold">{syncNote}</p>}
      </header>
      <main className="flex-1 px-4 pb-24 pt-4">{children}</main>
      {tap && (
        <div key={demoIndex} className="tap-bubble pointer-events-none fixed inset-x-3 bottom-20 z-50 flex items-center gap-3 rounded-2xl bg-ink/95 px-4 py-3 text-white shadow-2xl">
          <span className="tap-dot relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-lg">👆</span>
          <span className="text-[15px] font-semibold leading-snug">{tap}</span>
        </div>
      )}
      {tabs && (
        <nav className="sticky bottom-0 z-30 grid border-t border-line bg-paper" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTab?.(tab.id)}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${active === tab.id ? 'text-ink' : 'text-muted'}`}
            >
              <Icon name={tab.icon} size={22} />
              {tab.label}
              {!!tab.badge && (
                <span className="absolute right-[28%] top-1 rounded-full bg-persimmon px-1.5 text-[10px] text-white">{tab.badge}</span>
              )}
              {active === tab.id && <span className="absolute inset-x-6 top-0 h-0.5" style={{ background: ACCENT[role] }} />}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}

