import { GROUP_TITLE, GROUPS, STORES } from '../data'
import { forecastCopy, impactStats, ratioSeries } from '../engine'
import { pct } from '../format'
import { useApp } from '../store'
import type { Group } from '../types'
import { CountUp } from './CountUp'

export function ImpactView() {
  const engine = useApp((state) => state.engine)
  const chartStoreId = useApp((state) => state.chartStoreId)
  const chartGroup = useApp((state) => state.chartGroup)
  const setChart = useApp((state) => state.setChart)
  const demoRunning = useApp((state) => state.demoRunning)
  const stats = impactStats(engine)
  const series = ratioSeries(engine, chartStoreId, chartGroup)

  const tiles: { label: string; value: number; digits: number; prefix?: string; suffix?: string; note?: string }[] = [
    { label: 'Kg rescued', value: stats.kgRescued, digits: 1, suffix: ' kg' },
    { label: 'Meals sold', value: stats.mealsSold, digits: 0 },
    { label: 'Gross sales', value: stats.grossYen, digits: 0, prefix: '¥' },
    { label: 'Yamabuki share (73%)', value: stats.yamabukiYen, digits: 0, prefix: '¥' },
    { label: 'Platform fee (27%)', value: stats.platformYen, digits: 0, prefix: '¥' },
    { label: 'Incineration fee avoided', value: stats.incinerationYen, digits: 0, prefix: '¥' },
  ]

  return (
    <section>
      <p className="text-sm font-semibold uppercase tracking-wide text-persimmon">Impact</p>
      <h2 className="font-display text-4xl">What tonight created</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile) => (
          <article key={tile.label} className="rounded-3xl bg-paper p-4 shadow-sm">
            <p className="text-sm text-muted">{tile.label}</p>
            <p className="font-display text-3xl">
              {tile.prefix}
              <CountUp value={tile.value} digits={tile.digits} />
              {tile.suffix}
            </p>
          </article>
        ))}
        <article className="rounded-3xl bg-night p-4 text-cream sm:col-span-2 lg:col-span-3">
          <p className="text-sm text-cream/70">Kg sent to feed recycler</p>
          {engine.cutOffApplied ? (
            <p className="font-display text-3xl">
              <CountUp value={stats.recyclerKg} digits={1} /> kg
            </p>
          ) : (
            <p className="font-display text-3xl">—</p>
          )}
          {!engine.cutOffApplied && <p className="text-sm text-cream/70">Set at 22:00 from unreserved grams</p>}
        </article>
      </div>
      <p className="mt-4 text-sm">Scaled to 85 stores: ~¥150m per year for Yamabuki (assumption-based)</p>
      <div className="mt-6 rounded-3xl bg-paper p-4 shadow-sm">
        <h3 className="font-display text-2xl">AI surplus forecast</h3>
        <p className="mt-1 text-sm text-muted">{forecastCopy(engine, chartStoreId, chartGroup)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <select
            className="rounded-full border border-line bg-cream px-3 py-2"
            value={chartStoreId}
            disabled={demoRunning}
            onChange={(event) => setChart(event.target.value, chartGroup)}
          >
            {STORES.map((store) => (
              <option key={store.id} value={store.id}>
                {store.shortName}
              </option>
            ))}
          </select>
          <select
            className="rounded-full border border-line bg-cream px-3 py-2"
            value={chartGroup}
            disabled={demoRunning}
            onChange={(event) => setChart(chartStoreId, event.target.value as Group)}
          >
            {GROUPS.map((group) => (
              <option key={group} value={group}>
                {GROUP_TITLE[group]}
              </option>
            ))}
          </select>
          <span className="self-center text-sm text-persimmon">P10 {pct(series.p10)}</span>
        </div>
        <div className="overflow-hidden">
        <ForecastChart ratios={series.ratios} p10={series.p10} />
      </div>
      </div>
      <p className="mt-4 text-sm text-muted">
        Kg rescued is confirmed surplus after closing, and the P10 forecast before that. Prices, recipe grams, the ¥95/kg
        incineration fee, and the 27% platform fee are assumptions. All data is simulated.
      </p>
    </section>
  )
}

function ForecastChart({ ratios, p10 }: { ratios: number[]; p10: number }) {
  const width = 320
  const height = 140
  const min = 0.2
  const max = 1
  const x = (index: number) => (ratios.length <= 1 ? 0 : (index / (ratios.length - 1)) * width)
  const y = (value: number) => height - ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * (height - 8) - 4
  const points = ratios.map((value, index) => `${x(index)},${y(value)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full text-night" role="img" aria-label="Forecast history">
      <line x1="0" x2={width} y1={y(p10)} y2={y(p10)} stroke="#e15b2a" strokeDasharray="4 4" />
      <polyline fill="none" stroke="currentColor" strokeWidth="2" points={points} />
      {ratios.length > 0 && <circle cx={x(ratios.length - 1)} cy={y(ratios[ratios.length - 1])} r="4" fill="#e15b2a" />}
    </svg>
  )
}
