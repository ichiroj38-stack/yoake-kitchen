import { DELIVERY_LABEL, GROUP_TITLE, RECIPES, clockRank, recipeById, storeById } from '../data'
import { heldSummary, impactStats, kitchenPlan, tempIsHigh } from '../engine'
import { formatGrams, formatKg } from '../format'
import { useApp } from '../store'

export function KitchenView() {
  const engine = useApp((state) => state.engine)
  const locked = clockRank(engine.clock) >= clockRank('22:00')
  const held = heldSummary(engine)
  const plan = kitchenPlan(engine)
  const recycler = impactStats(engine).recyclerKg

  if (!locked) {
    return (
      <section>
        <p className="text-sm font-semibold uppercase tracking-wide text-matcha">Kitchen</p>
        <h2 className="font-display text-4xl">Orders close at 22:00</h2>
        <p className="mt-3 text-lg" data-testid="kitchen-holding">
          {held.count} orders · {held.meals} meals on hold
        </p>
      </section>
    )
  }

  return (
    <section>
      <div className="no-print">
        <p className="text-sm font-semibold uppercase tracking-wide text-matcha">Kitchen</p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-4xl">Production plan</h2>
          <button type="button" onClick={() => window.print()} className="min-h-11 rounded-full bg-night px-4 font-semibold text-cream">
            Print labels
          </button>
        </div>
        <p className="mt-2 text-sm text-muted">To feed recycler: {formatKg(recycler)} kg</p>
        {plan.length === 0 ? (
          <p className="mt-6">No meals were sold. Surplus goes to the feed recycler.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className="py-2 pr-3">Recipe</th>
                  <th className="py-2 pr-3">Meals</th>
                  <th className="py-2">Pick list</th>
                </tr>
              </thead>
              <tbody>
                {plan.map((row) => {
                  const recipe = recipeById(row.recipeId)
                  return (
                    <tr key={row.recipeId} className="border-b border-line align-top">
                      <td className="py-3 pr-3">
                        <p className="font-semibold">{recipe?.name}</p>
                        <ol className="mt-2 list-decimal space-y-1 pl-4 text-muted">
                          {recipe?.steps.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                      </td>
                      <td className="py-3 pr-3 font-display text-2xl">{row.meals}</td>
                      <td className="py-3">
                        <ul>
                          {row.picks.map((pick) => (
                            <li key={`${pick.group}-${pick.storeId}`}>
                              {GROUP_TITLE[pick.group]} {formatGrams(pick.grams)} · {storeById(pick.storeId)?.name}
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <h3 className="mt-8 font-display text-2xl">Collection temperature</h3>
        <p className="text-sm text-muted">Mock log. Flag anything above 10°C.</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {(engine.temps ?? []).map((reading) => {
            const high = tempIsHigh(reading.celsius)
            return (
              <li key={reading.storeId} className={`rounded-2xl px-4 py-3 ${high ? 'bg-persimmon text-white' : 'bg-paper'}`}>
                <p className="font-semibold">{storeById(reading.storeId)?.name}</p>
                <p>
                  {reading.celsius.toFixed(1)}°C · {high ? 'Hold — above 10°C' : 'OK'}
                </p>
              </li>
            )
          })}
        </ul>
      </div>
      <div id="labels" className="mt-8 grid gap-4 md:grid-cols-2">
        {plan.map((row) => {
          const recipe = RECIPES.find((item) => item.id === row.recipeId)
          if (!recipe) return null
          const sources = [...new Set(row.picks.map((pick) => storeById(pick.storeId)?.name).filter(Boolean))]
          return (
            <article key={recipe.id} className="label-card rounded-3xl border border-ink bg-paper p-4">
              <p className="text-xs uppercase tracking-wide">Batch · {row.meals} meals</p>
              <h3 className="font-display text-2xl">{recipe.name}</h3>
              <p className="mt-2 text-sm">
                Ingredients: {recipe.needs.map((need) => `${GROUP_TITLE[need.group]} ${need.grams} g`).join(', ')}
                {recipe.pantry.length > 0 ? `. Pantry: ${recipe.pantry.join(', ')}` : ''}
              </p>
              <p className="mt-2 text-sm">
                Allergens: {recipe.allergens.length > 0 ? recipe.allergens.join(', ') : 'None of the 8 mandatory allergens'}
              </p>
              {recipe.contains.length > 0 && <p className="text-sm">Contains: {recipe.contains.join(', ')}</p>}
              <p className="mt-2 text-sm">Use-by: {DELIVERY_LABEL}</p>
              <p className="text-sm">Keep at 10°C or below</p>
              <p className="mt-2 text-sm">Maker: Yamabuki Retail Holdings, Sakai Main kitchen</p>
              <p className="text-sm">Platform: Yoake Kitchen</p>
              <p className="mt-2 text-sm">Source stores: {sources.join(', ') || '—'}</p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
