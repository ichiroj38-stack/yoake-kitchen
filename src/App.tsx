import { useEffect } from 'react'
import { BuyerView } from './components/BuyerView'
import { ImpactView } from './components/ImpactView'
import { KitchenView } from './components/KitchenView'
import { StoreView } from './components/StoreView'
import { TopBar } from './components/TopBar'
import { DEMO } from './demo'
import { useApp } from './store'

export function App() {
  const role = useApp((state) => state.role)
  const caption = useApp((state) => state.demoCaption)
  const demoIndex = useApp((state) => state.demoIndex)
  const demoRunning = useApp((state) => state.demoRunning)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [role])

  return (
    <div className="min-h-dvh bg-cream text-ink">
      <TopBar />
      <main className={`mx-auto max-w-6xl px-4 py-4 ${caption ? 'pb-36' : 'pb-10'}`}>
        {role === 'store' && <StoreView />}
        {role === 'buyer' && <BuyerView />}
        {role === 'kitchen' && <KitchenView />}
        {role === 'impact' && <ImpactView />}
      </main>
      {caption && (
        <div
          className="no-print fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-night text-cream"
          aria-live="polite"
        >
          <div className="h-1 bg-white/10">
            <div
              className="h-full bg-persimmon transition-all"
              style={{ width: `${Math.min(100, (demoIndex / DEMO.length) * 100)}%` }}
            />
          </div>
          <p className="px-4 py-3 text-lg leading-snug">
            <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-gold">
              {demoRunning ? 'Demo' : 'Done'}
            </span>
            {caption}
          </p>
        </div>
      )}
    </div>
  )
}
