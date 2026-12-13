import { useEffect, useState } from 'react'
import { BUYERS, RECIPES, recipeById } from '../data'
import { canOrder, cardStatus, rawMeals, shownMeals } from '../engine'
import { formatYen } from '../format'
import { useApp } from '../store'

export function BuyerView() {
  const engine = useApp((state) => state.engine)
  const buyerId = useApp((state) => state.selectedBuyerId)
  const setSelectedBuyer = useApp((state) => state.setSelectedBuyer)
  const panel = useApp((state) => state.buyerPanel)
  const setBuyerPanel = useApp((state) => state.setBuyerPanel)
  const cart = useApp((state) => state.cart)
  const demoRunning = useApp((state) => state.demoRunning)
  const buyer = BUYERS.find((item) => item.id === buyerId)
  const myOrders = engine.orders.filter((order) => order.buyerId === buyerId)

  useEffect(() => {
    const id = engine.highlightIds[0]
    if (!id) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(`recipe-${id}`)?.scrollIntoView({
      block: 'center',
      behavior: reduce ? 'auto' : 'smooth',
    })
  }, [engine.highlightIds])

  return (
    <section className="mx-auto max-w-md">
      <p className="text-sm font-semibold uppercase tracking-wide text-persimmon">Buyer</p>
      <h2 className="font-display text-3xl leading-tight">Tomorrow's breakfast</h2>
      <p className="text-sm text-muted">Delivered 05:30–07:30</p>
      <label className="mt-4 block text-sm font-semibold">
        Who's ordering
        <select
          className="mt-1 w-full rounded-2xl border border-line bg-paper px-3 py-3 text-base"
          value={buyerId}
          disabled={demoRunning}
          onChange={(event) => setSelectedBuyer(event.target.value)}
        >
          {BUYERS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {buyer && (
        <p className="mt-2 text-sm text-muted">
          {buyer.type} · Drop-off: {buyer.dropAddress}
        </p>
      )}
      <div className="mt-4 grid grid-cols-3 gap-2">
        {(
          [
            ['menu', 'Menu'],
            ['cart', `Cart ${cart.length ? cart.reduce((sum, line) => sum + line.meals, 0) : ''}`.trim()],
            ['orders', `Orders ${myOrders.length || ''}`.trim()],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            disabled={demoRunning}
            onClick={() => setBuyerPanel(id)}
            className={`min-h-11 rounded-full text-sm font-semibold ${panel === id ? 'bg-night text-cream' : 'bg-paper'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {engine.banner && (
        <p data-testid="banner" className="mt-4 rounded-2xl bg-persimmon px-4 py-3 text-sm font-medium leading-relaxed text-white rise" aria-live="polite">
          {engine.banner}
        </p>
      )}
      {engine.notices
        .filter((notice) => notice.kind === 'cancel' && notice.buyerId === buyerId)
        .map((notice) => (
          <p key={notice.id} className="mt-3 rounded-2xl bg-gold/30 px-4 py-3 text-sm">
            {notice.text}
          </p>
        ))}
      {panel === 'menu' && <Menu />}
      {panel === 'cart' && <Cart />}
      {panel === 'orders' && <Orders />}
    </section>
  )
}

function Menu() {
  const engine = useApp((state) => state.engine)
  const [drafts, setDrafts] = useState<Record<string, number>>({})
  const open = canOrder(engine)
  const feed = engine.feed.slice(0, 6)

  return (
    <div className="mt-4 space-y-3">
      {!open && (
        <p className="rounded-2xl bg-paper px-4 py-3 text-sm">
          {engine.cutOffApplied || engine.clock === '22:00' || engine.clock === '04:00' || engine.clock === '07:30'
            ? 'Ordering is closed for tonight.'
            : 'Orders open from 17:00 until 22:00.'}
        </p>
      )}
      {engine.lots.length === 0 && <p className="text-sm text-muted">Stores have not registered surplus yet.</p>}
      {RECIPES.map((recipe) => {
        const shown = shownMeals(rawMeals(engine, recipe.id))
        const status = cardStatus(engine, recipe.id, shown)
        const highlighted = engine.highlightIds.includes(recipe.id)
        const draft = Math.min(Math.max(10, drafts[recipe.id] ?? Math.min(10, shown || 10)), Math.max(shown, 10))
        return (
          <article
            key={recipe.id}
            id={`recipe-${recipe.id}`}
            data-testid={`recipe-${recipe.id}`}
            className={`rounded-3xl border bg-paper p-4 shadow-sm ${
              status === 'open' ? 'border-line' : 'border-line opacity-70'
            } ${highlighted ? 'ring-2 ring-persimmon rise' : ''}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                {highlighted && <p className="text-xs font-semibold uppercase tracking-wide text-persimmon">Just in</p>}
                <h3 className="font-display text-2xl leading-tight">{recipe.name}</h3>
              </div>
              <p className="font-semibold">{formatYen(recipe.priceYen)}</p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {recipe.allergens.length === 0 ? (
                <span className="rounded-full bg-matcha/10 px-2 py-1 text-xs text-matcha">No major allergens</span>
              ) : (
                recipe.allergens.map((allergen) => (
                  <span key={allergen} className="rounded-full bg-gold/25 px-2 py-1 text-xs">
                    {allergen}
                  </span>
                ))
              )}
            </div>
            {recipe.contains.length > 0 && (
              <p className="mt-2 text-xs text-muted">Contains {recipe.contains.join(', ')}</p>
            )}
            {status === 'open' ? (
              <>
                <p className="mt-3 font-display text-4xl leading-none" data-testid={`meals-${recipe.id}`}>
                  <span key={shown} className="meal-pop inline-block">
                    {shown}
                  </span>{' '}
                  <span className="text-lg">meals left</span>
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    className="min-h-12 min-w-14 rounded-full bg-cream text-lg font-semibold"
                    disabled={!open || draft <= 10}
                    onClick={() => setDrafts((current) => ({ ...current, [recipe.id]: Math.max(10, draft - 10) }))}
                  >
                    −10
                  </button>
                  <span className="w-10 text-center font-semibold">{draft}</span>
                  <button
                    type="button"
                    className="min-h-12 min-w-14 rounded-full bg-cream text-lg font-semibold"
                    disabled={!open || draft + 10 > shown}
                    onClick={() => setDrafts((current) => ({ ...current, [recipe.id]: draft + 10 }))}
                  >
                    +10
                  </button>
                  <button
                    type="button"
                    data-testid={`order-${recipe.id}`}
                    disabled={!open}
                    onClick={() => useApp.getState().addToCart(recipe.id, draft)}
                    className="min-h-12 flex-1 rounded-full bg-persimmon font-semibold text-white disabled:opacity-40"
                  >
                    Order
                  </button>
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm font-semibold">
                {status === 'soldout' ? 'Sold out — more may appear as stores register' : 'Waiting for ingredients'}
              </p>
            )}
          </article>
        )
      })}
      <aside className="rounded-3xl bg-night px-4 py-4 text-cream">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="live-dot h-2 w-2 rounded-full bg-gold" />
          Live
        </p>
        {feed.length === 0 ? (
          <p className="mt-2 text-sm text-cream/70">Quiet so far. Registrations and orders show up here.</p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm">
            {feed.map((item) => (
              <li key={item.id}>{item.text}</li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  )
}

function Cart() {
  const cart = useApp((state) => state.cart)
  const setCartMeals = useApp((state) => state.setCartMeals)
  const checkout = useApp((state) => state.checkout)
  const cardNumber = useApp((state) => state.cardNumber)
  const cardExpiry = useApp((state) => state.cardExpiry)
  const cardName = useApp((state) => state.cardName)
  const setCard = useApp((state) => state.setCard)
  const formError = useApp((state) => state.formError)
  const demoRunning = useApp((state) => state.demoRunning)
  const engine = useApp((state) => state.engine)
  const total = cart.reduce((sum, line) => sum + (recipeById(line.recipeId)?.priceYen ?? 0) * line.meals, 0)

  return (
    <form
      className="mt-4 space-y-3 rounded-3xl bg-paper p-4 shadow-sm"
      onSubmit={(event) => {
        event.preventDefault()
        checkout()
      }}
    >
      <h3 className="font-display text-2xl">Cart</h3>
      {cart.length === 0 && <p className="text-sm text-muted">Your cart is empty.</p>}
      {cart.map((line) => {
        const recipe = recipeById(line.recipeId)
        const shown = shownMeals(rawMeals(engine, line.recipeId))
        if (!recipe) return null
        return (
          <div key={line.recipeId} className="flex items-center justify-between gap-2 border-b border-line py-2">
            <div>
              <p className="font-semibold">{recipe.name}</p>
              <p className="text-sm text-muted">{formatYen(recipe.priceYen * line.meals)}</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className="min-h-10 rounded-full bg-cream px-3" disabled={demoRunning} onClick={() => setCartMeals(line.recipeId, line.meals - 10)}>
                −10
              </button>
              <span>{line.meals}</span>
              <button
                type="button"
                className="min-h-10 rounded-full bg-cream px-3"
                disabled={demoRunning || line.meals + 10 > shown}
                onClick={() => setCartMeals(line.recipeId, line.meals + 10)}
              >
                +10
              </button>
            </div>
          </div>
        )
      })}
      <p className="font-display text-3xl">{formatYen(total)}</p>
      <p className="text-sm text-muted">Hold only. Captured at 22:00 if the kitchen can cook it. A shortfall releases the hold.</p>
      <label className="block text-sm font-semibold">
        Card number
        <input
          className="mt-1 w-full rounded-2xl border border-line px-3 py-3 text-base"
          value={cardNumber}
          disabled={demoRunning}
          onChange={(event) => setCard({ cardNumber: event.target.value })}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm font-semibold">
          Expiry
          <input
            className="mt-1 w-full rounded-2xl border border-line px-3 py-3 text-base"
            value={cardExpiry}
            disabled={demoRunning}
            onChange={(event) => setCard({ cardExpiry: event.target.value })}
          />
        </label>
        <label className="text-sm font-semibold">
          Name
          <input
            className="mt-1 w-full rounded-2xl border border-line px-3 py-3 text-base"
            value={cardName}
            disabled={demoRunning}
            onChange={(event) => setCard({ cardName: event.target.value })}
          />
        </label>
      </div>
      {formError && <p className="text-sm font-semibold text-persimmon">{formError}</p>}
      <button type="submit" disabled={demoRunning || cart.length === 0} className="min-h-12 w-full rounded-full bg-persimmon font-semibold text-white disabled:opacity-40">
        Place hold
      </button>
    </form>
  )
}

function Orders() {
  const buyerId = useApp((state) => state.selectedBuyerId)
  const allOrders = useApp((state) => state.engine.orders)
  const orders = allOrders.filter((order) => order.buyerId === buyerId)
  return (
    <div className="mt-4 space-y-3">
      {orders.length === 0 && <p className="text-sm text-muted">No orders yet.</p>}
      {orders.map((order) => {
        const recipe = recipeById(order.recipeId)
        return (
          <article key={order.id} className="rounded-3xl bg-paper p-4 shadow-sm">
            <h3 className="font-display text-xl">{recipe?.name}</h3>
            <p>
              {order.meals} meals · {formatYen((recipe?.priceYen ?? 0) * order.meals)}
            </p>
            <p className="mt-1 text-sm font-semibold capitalize">
              {order.status} · {order.paymentStatus}
            </p>
            {order.paymentStatus === 'authorized' && <p className="text-sm text-muted">On hold until 22:00</p>}
          </article>
        )
      })}
    </div>
  )
}
