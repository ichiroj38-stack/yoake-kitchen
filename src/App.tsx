import { BuyerView } from './components/BuyerView'
import { DriverView } from './components/DriverView'
import { ImpactView } from './components/ImpactView'
import { KitchenView } from './components/KitchenView'
import { Showcase } from './components/Showcase'
import { StoreView } from './components/StoreView'
import { appPath } from './store'

/** Each app has its own URL: /store, /order (buyers), /kitchen. "/" shows all three side by side. */
export function App() {
  if (appPath === '/store') return <StoreView />
  if (appPath === '/order' || appPath === '/buyer') return <BuyerView />
  if (appPath === '/kitchen') return <KitchenView />
  if (appPath === '/driver') return <DriverView />
  if (appPath === '/impact')
    return (
      <div className="min-h-dvh bg-cream p-4">
        <ImpactView />
      </div>
    )
  return <Showcase />
}
