import { useEffect, useState } from 'react'
import { DEMO } from '../demo'
import { impactStats } from '../engine'
import { formatKg, formatYen } from '../format'
import { useApp } from '../store'
import { MILESTONES, dayOf, fmtMinute } from '../time'
import { useNow } from './AppShell'

const PHONES = [
  { src: '/store?embed', title: 'Store app', who: 'Store staff register surplus' },
  { src: '/order?embed', title: 'Buyer app', who: 'Teams order tomorrow’s breakfast' },
  { src: '/kitchen?embed', title: 'Kitchen app', who: 'Hub kitchen cooks overnight' },
  { src: '/driver?embed', title: 'Driver app', who: 'Collects at night, delivers at dawn' },
]

const SPEEDS = [
  { label: 'Pause', speed: 0 },
  { label: 'Real time', speed: 1 },
  { label: '×60', speed: 60 },
  { label: '×300', speed: 300 },
]

const PHONE_W = 390
const PHONE_H = 780

/** Presenter page: the three separate apps side by side, all on one shared night. */
export function Showcase() {
  const engine = useApp((state) => state.engine)
  const setTime = useApp((state) => state.setTime)
  const driveClock = useApp((state) => state.driveClock)
  const runDemo = useApp((state) => state.runDemo)
  const reset = useApp((state) => state.reset)
  const demoRunning = useApp((state) => state.demoRunning)
  const caption = useApp((state) => state.demoCaption)
  const now = useNow()
  const speed = engine.timeline?.speed ?? 0
  const stats = impactStats(engine)
  const [scale, setScale] = useState(0.8)

  useEffect(() => {
    const fit = () => {
      const byHeight = (window.innerHeight - 290) / PHONE_H
      const byWidth = (window.innerWidth - 100) / (PHONE_W * 4 + 60)
      setScale(Math.max(0.45, Math.min(1, byHeight, byWidth)))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  // This page owns the clock: when the night crosses 17:00, 21:00, 22:00… apply that phase for everyone.
  useEffect(() => {
    driveClock()
  }, [Math.floor(now), driveClock])

  const progress = Math.min(1, Math.max(0, (now - 960) / (1890 - 960)))

  return (
    <div className="min-h-dvh bg-night text-cream">
      <header className="mx-auto max-w-[1300px] px-6 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl">Yoake Kitchen</h1>
            <p className="text-sm text-cream/70">Tonight's supermarket surplus becomes tomorrow's breakfast — four apps, one live night.</p>
          </div>
          <div className="flex items-end gap-4">
            <div className="text-right">
              <p className="font-display text-4xl leading-none tabular-nums">{fmtMinute(now)}</p>
              <p className="text-xs text-cream/60">{dayOf(now)}</p>
            </div>
            <div className="flex gap-1 rounded-full bg-white/10 p-1">
              {SPEEDS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  disabled={demoRunning}
                  onClick={() => setTime(now, s.speed)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${speed === s.speed ? 'bg-cream text-night' : ''}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <button type="button" disabled={demoRunning} onClick={() => void runDemo()} className="rounded-full bg-persimmon px-4 py-2 text-sm font-semibold disabled:opacity-60">
              {demoRunning ? 'Demo running' : 'Run demo'}
            </button>
            <button type="button" onClick={reset} className="rounded-full border border-white/25 px-4 py-2 text-sm font-semibold">
              Reset
            </button>
          </div>
        </div>

        <div className="relative mt-4">
          <div className="h-1 rounded bg-white/10">
            <div className="h-1 rounded bg-persimmon transition-all" style={{ width: `${progress * 100}%` }} />
          </div>
          <div className="mt-2 flex justify-between">
            {MILESTONES.map((m) => {
              const passed = now >= m.minute
              return (
                <button
                  key={m.minute}
                  type="button"
                  disabled={demoRunning || passed}
                  onClick={() => setTime(m.minute)}
                  title={passed ? 'Already passed' : `Jump to ${m.short}`}
                  className={`text-left text-[11px] leading-tight ${passed ? 'text-cream' : 'text-cream/50 hover:text-cream'}`}
                >
                  <span className="font-semibold tabular-nums">{m.short}</span>
                  <br />
                  {m.label}
                </button>
              )
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto mt-4 flex max-w-[1700px] justify-center gap-4 px-4">
        {PHONES.map((phone) => (
          <figure key={phone.src} className="flex flex-col items-center">
            <figcaption className="mb-2 text-center">
              <p className="text-sm font-semibold">{phone.title}</p>
              <p className="text-[11px] text-cream/60">{phone.who}</p>
            </figcaption>
            <div
              className="overflow-hidden rounded-[32px] border-[6px] border-black bg-black shadow-2xl"
              style={{ width: PHONE_W * scale + 12, height: PHONE_H * scale + 12 }}
            >
              <iframe
                title={phone.title}
                src={phone.src}
                style={{ width: PHONE_W, height: PHONE_H, transform: `scale(${scale})`, transformOrigin: 'top left', border: 0 }}
              />
            </div>
          </figure>
        ))}
      </main>

      <footer className="mx-auto mt-4 flex max-w-[1300px] flex-wrap justify-center gap-8 px-6 pb-24 text-center">
        {[
          ['Meals sold', String(stats.mealsSold)],
          ['Sales', formatYen(stats.grossYen)],
          ['To Yamabuki (73%)', formatYen(stats.yamabukiYen)],
          ['Surplus registered', `${formatKg(stats.kgRescued)} kg`],
          ['Incineration avoided', formatYen(stats.incinerationYen)],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="font-display text-2xl tabular-nums">{value}</p>
            <p className="text-[11px] text-cream/60">{label}</p>
          </div>
        ))}
      </footer>

      {caption && (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-black/80" aria-live="polite">
          <div className="h-1 bg-white/10">
            <div className="h-full bg-persimmon transition-all" style={{ width: `${Math.min(100, (useApp.getState().demoIndex / DEMO.length) * 100)}%` }} />
          </div>
          <p className="mx-auto max-w-[1300px] px-6 py-3 text-lg">{caption}</p>
        </div>
      )}
    </div>
  )
}
