import { useEffect, useState } from 'react'
import { BUYERS, CATALOG, RECIPES, recipeById } from '../data'
import { canOrder, cardStatus, rawMeals, shownMeals } from '../engine'
import { formatKg, formatYen } from '../format'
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
    <section className="mx-auto max-w-2xl">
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

function Spark({ values, up }: { values: number[]; up: boolean | null }) {
  const w = 96
  const h = 28
  if (values.length < 2) return <svg width={w} height={h} aria-hidden />
  const max = Math.max(10, ...values)
  const step = w / (values.length - 1)
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`)
  const color = up == null ? '#8a8174' : up ? '#1f8a5b' : '#d2452b'
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <polyline points={`0,${h} ${pts.join(' ')} ${w},${h}`} fill={color} opacity="0.12" stroke="none" />
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}

function Delta({ value }: { value: number }) {
  if (value === 0) return <span className="text-xs text-muted tabular-nums">±0</span>
  const up = value > 0
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${up ? 'bg-[#1f8a5b]/12 text-[#1f8a5b]' : 'bg-[#d2452b]/12 text-[#d2452b]'}`}
    >
      {up ? '▲' : '▼'} {Math.abs(value)}
    </span>
  )
}

function Menu() {
  const engine = useApp((state) => state.engine)
  const [drafts, setDrafts] = useState<Record<string, number>>({})
  const [picked, setPicked] = useState<string | null>(null)
  const open = canOrder(engine)
  const ticks = engine.ticks ?? []
  const last = ticks[ticks.length - 1]
  const prev = ticks[ticks.length - 2]
  const first = ticks[0]
  const total = RECIPES.reduce((sum, recipe) => sum + shownMeals(rawMeals(engine, recipe.id)), 0)
  const prevTotal = prev ? RECIPES.reduce((sum, recipe) => sum + (prev.meals[recipe.id] ?? 0), 0) : total
  const tape = [...ticks].reverse().slice(0, 10)

  return (
    <div className="mt-4 space-y-3">
      <div className="overflow-hidden rounded-2xl bg-night text-cream">
        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
            <span className={`h-2 w-2 rounded-full ${open ? 'live-dot bg-[#3ccf8e]' : 'bg-cream/40'}`} />
            {open ? 'Market open · live' : engine.cutOffApplied ? 'Market closed' : 'Opens 17:00'}
          </p>
          <p className="text-xs text-cream/60">Updates as stores register and buyers order</p>
        </div>
        <div className="flex items-end gap-3 px-4 pb-2 pt-1">
          <p className="font-display text-4xl tabular-nums" data-testid="market-total">
            <span key={total} className="meal-pop inline-block">{total}</span>
          </p>
          <p className="pb-1 text-sm text-cream/70">{engine.cutOffApplied ? 'meals of surplus left unsold (goes to the feed recycler)' : 'meals available'}</p>
          <span className="pb-1.5">
            <Delta value={total - prevTotal} />
          </span>
        </div>
        <div className="ticker border-t border-white/10 py-2 text-xs">
          <div className="ticker-track">
            {[...tape, ...tape].map((tick, index) => (
              <span key={`${tick.id}-${index}`} className="mx-4 whitespace-nowrap text-cream/80">
                <span className="text-cream/50">{tick.clock}</span> {tick.text}
              </span>
            ))}
          </div>
        </div>
      </div>

      {!open && (
        <p className="rounded-2xl bg-paper px-4 py-3 text-sm">
          {engine.cutOffApplied || engine.clock === '22:00' || engine.clock === '04:00' || engine.clock === '07:30'
            ? 'Ordering is closed for tonight.'
            : 'Orders open from 18:30 until 22:00. Watch the board — stores are registering now.'}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-line bg-paper">
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-3 border-b border-line px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted sm:grid-cols-[1fr_70px_80px_100px_auto]">
          <span>Dish</span>
          <span className="hidden text-right sm:block">Price</span>
          <span className="text-right">Available</span>
          <span className="hidden sm:block">Trend</span>
          <span className="text-right">Change</span>
        </div>
        <p className="border-b border-line px-3 py-1.5 text-[11px] text-muted">Tap a dish to order. Counts move as stores register and other buyers order.</p>
        {RECIPES.map((recipe) => {
          const shown = shownMeals(rawMeals(engine, recipe.id))
          const status = cardStatus(engine, recipe.id, shown)
          const before = prev?.meals[recipe.id] ?? shown
          const change = shown - before
          const series = ticks.map((tick) => tick.meals[recipe.id] ?? 0)
          const sinceOpen = shown - (first?.meals[recipe.id] ?? 0)
          const highlighted = engine.highlightIds.includes(recipe.id)
          const draft = Math.min(Math.max(10, drafts[recipe.id] ?? 10), Math.max(shown, 10))
          const flash = last && change !== 0 ? (change > 0 ? 'flash-up' : 'flash-down') : ''
          return (
            <article
              key={recipe.id}
              id={`recipe-${recipe.id}`}
              data-testid={`recipe-${recipe.id}`}
              className={`border-b border-line last:border-b-0 ${status === 'open' ? '' : 'opacity-60'} ${highlighted ? 'bg-gold/10' : ''}`}
            >
              <div
                key={`${last?.id}-${shown}`}
                role="button"
                tabIndex={0}
                aria-expanded={picked === recipe.id}
                onClick={() => setPicked(picked === recipe.id ? null : recipe.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') setPicked(picked === recipe.id ? null : recipe.id)
                }}
                className={`grid cursor-pointer hover:bg-cream/60 grid-cols-[1fr_auto_auto] items-center gap-3 px-3 py-2.5 sm:grid-cols-[1fr_70px_80px_100px_auto] ${flash}`}>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{recipe.name}</p>
                  <p className="truncate text-[11px] text-muted">
                    {recipe.needs.map((need) => need.group).join(' · ')}
                    {recipe.allergens.length > 0 && ` · contains ${recipe.allergens.join(', ')}`}
                  </p>
                </div>
                <span className="hidden text-right text-sm tabular-nums sm:block">{formatYen(recipe.priceYen)}</span>
                <span className="text-right font-display text-2xl tabular-nums" data-testid={`meals-${recipe.id}`}>
                  {shown}
                </span>
                <span className="hidden sm:block">
                  <Spark values={series} up={sinceOpen === 0 ? null : sinceOpen > 0} />
                </span>
                <span className="text-right">
                  <Delta value={change} />
                </span>
              </div>
              {status !== 'open' ? null : picked === recipe.id || highlighted ? (
                <div className="flex items-center gap-2 px-3 pb-2.5">
                  <button
                    type="button"
                    className="h-9 w-12 rounded-full bg-cream text-sm font-semibold"
                    disabled={!open || draft <= 10}
                    onClick={() => setDrafts((current) => ({ ...current, [recipe.id]: Math.max(10, draft - 10) }))}
                  >
                    −10
                  </button>
                  <span className="w-10 text-center text-sm font-semibold tabular-nums">{draft}</span>
                  <button
                    type="button"
                    className="h-9 w-12 rounded-full bg-cream text-sm font-semibold"
                    disabled={!open || draft + 10 > shown}
                    onClick={() => setDrafts((current) => ({ ...current, [recipe.id]: draft + 10 }))}
                  >
                    +10
                  </button>
                  <span className="text-xs text-muted sm:hidden">{formatYen(recipe.priceYen)}</span>
                  <button
                    type="button"
                    data-testid={`order-${recipe.id}`}
                    disabled={!open}
                    onClick={() => useApp.getState().addToCart(recipe.id, draft)}
                    className="ml-auto h-9 rounded-full bg-persimmon px-5 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    Order {formatYen(recipe.priceYen * draft)}
                  </button>
                </div>
              ) : null}
              {status !== 'open' && (
                <p className="px-3 pb-2.5 text-xs font-semibold text-muted">
                  {status === 'soldout' ? 'Sold out — may come back as stores register' : 'Waiting for ingredients'}
                </p>
              )}
            </article>
          )
        })}
      </div>

      <div className="rounded-2xl border border-line bg-paper p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Ingredient pool across all stores</p>
        <div className="mt-2 grid grid-cols-5 gap-2">
          {CATALOG.map((item) => {
            const grams = last?.grams[item.group] ?? 0
            const diff = grams - (prev?.grams[item.group] ?? grams)
            return (
              <div key={item.group} className="rounded-xl px-2 py-1.5 text-center" style={{ background: item.tint }}>
                <p className="text-lg leading-none">{item.icon}</p>
                <p className="text-sm font-semibold tabular-nums">{formatKg(grams / 1000)} kg</p>
                {diff !== 0 && (
                  <p className={`text-[10px] font-semibold tabular-nums ${diff > 0 ? 'text-[#1f8a5b]' : 'text-[#d2452b]'}`}>
                    {diff > 0 ? '▲' : '▼'} {formatKg(Math.abs(diff) / 1000)}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </div>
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
