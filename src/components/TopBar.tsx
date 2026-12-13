import { CLOCKS, dayLabel, phaseBlurb } from '../data'
import { isJudge, useApp } from '../store'
import type { Role } from '../types'

const ROLES: { id: Role; label: string }[] = [
  { id: 'store', label: 'Store' },
  { id: 'buyer', label: 'Buyer' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'impact', label: 'Impact' },
]

export function TopBar() {
  const role = useApp((state) => state.role)
  const clock = useApp((state) => state.engine.clock)
  const demoRunning = useApp((state) => state.demoRunning)
  const setRole = useApp((state) => state.setRole)
  const setClock = useApp((state) => state.setClock)
  const runDemo = useApp((state) => state.runDemo)
  const reset = useApp((state) => state.reset)
  const live = useApp((state) => state.live)
  const syncNote = useApp((state) => state.syncNote)
  const badge = (
    <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold">
      <span className={`h-2 w-2 rounded-full ${live === 'live' ? 'live-dot bg-[#3ccf8e]' : live === 'connecting' ? 'bg-gold' : 'bg-cream/40'}`} />
      {live === 'live' ? 'Live · shared with everyone' : live === 'connecting' ? 'Connecting…' : 'This device only'}
    </span>
  )

  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/10 bg-night text-cream">
      <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
              <path d="M4 22c5-9 19-9 24 0" fill="none" stroke="#e15b2a" strokeWidth="2" />
              <circle cx="23" cy="11" r="3" fill="#d7a441" />
            </svg>
            <h1 className="font-display text-xl leading-none">Yoake Kitchen</h1>
          </div>
          <p className="mt-1 text-sm text-cream/70">Tonight's surplus, tomorrow's breakfast</p>
        </div>
        {isJudge ? (
          <div className="flex shrink-0 flex-col items-end gap-1">
            {badge}
            <p className="text-xs text-cream/70">
              {clock} · {phaseBlurb(clock)}
            </p>
          </div>
        ) : (
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden sm:block">{badge}</span>
          <button
            type="button"
            data-testid="run-demo"
            disabled={demoRunning}
            onClick={() => void runDemo()}
            className="min-h-11 rounded-full bg-persimmon px-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {demoRunning ? 'Running' : 'Run demo'}
          </button>
          <button
            type="button"
            data-testid="reset"
            onClick={reset}
            className="min-h-11 rounded-full border border-white/20 px-3 text-sm font-semibold"
          >
            Reset
          </button>
        </div>
        )}
      </div>
      {syncNote && <p className="mx-auto max-w-6xl px-4 pb-2 text-xs text-gold">{syncNote}</p>}
      {!isJudge && (
      <>
      <div className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pb-2">
        {ROLES.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`role-${item.id}`}
            aria-pressed={role === item.id}
            disabled={demoRunning}
            onClick={() => setRole(item.id)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${
              role === item.id ? 'bg-cream text-night' : 'bg-white/10 text-cream'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 pb-3">
        <div className="shrink-0 pr-2">
          <p className="font-display text-lg leading-none">{clock}</p>
          <p className="text-xs text-cream/70">
            {dayLabel(clock)} · {phaseBlurb(clock)}
          </p>
        </div>
        {CLOCKS.filter((item) => item.button).map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`clock-${item.id}`}
            aria-pressed={clock === item.id}
            disabled={demoRunning}
            onClick={() => setClock(item.id)}
            className={`min-h-10 shrink-0 rounded-full px-3 text-xs font-semibold ${
              clock === item.id ? 'bg-gold text-night' : 'bg-white/10'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      </>
      )}
    </header>
  )
}
