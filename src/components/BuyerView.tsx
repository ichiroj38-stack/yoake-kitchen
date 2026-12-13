import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import { photoFor } from '../photos'
import {
  BUYERS,
  DISH_INFO,
  FULFILMENT,
  GROUP_NOUN,
  MENU_CATEGORIES,
  PAYMENTS,
  RECIPES,
  recipeById,
  type MenuCategory,
} from '../data'
import { availableGrams, canOrder, cardStatus, rawMeals, rawMealsWithCart, shownMeals } from '../engine'
import { formatGrams, formatYen } from '../format'
import { useApp } from '../store'
import type { EngineState, Recipe } from '../types'
import { AppShell, embedded, useDemoStep } from './AppShell'

function missingFor(engine: EngineState, recipe: Recipe) {
  return recipe.needs
    .map((need) => ({ group: need.group, short: need.grams * 10 - Math.max(0, availableGrams(engine, need.group)) }))
    .filter((row) => row.short > 0)
}

function DishThumb({ id }: { id: string }) {
  const photo = photoFor(id, 200)
  return (
    <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl" style={{ background: DISH_INFO[id]?.bg }}>
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <Icon name={DISH_INFO[id]?.icon} size={20} />}
    </div>
  )
}

function DishArt({ id, size = 'card', muted = false }: { id: string; size?: 'card' | 'hero'; muted?: boolean }) {
  const info = DISH_INFO[id]
  return (
    <div
      className={`grid place-items-center overflow-hidden ${size === 'hero' ? 'h-44' : 'h-28 rounded-2xl'} ${muted ? 'grayscale' : ''}`}
      style={{ background: `radial-gradient(circle at 30% 30%, #fff8 0, transparent 55%), ${info?.bg ?? '#eee'}` }}
      aria-hidden
    >
      {photoFor(id) ? (
        <img src={photoFor(id, size === 'hero' ? 800 : 400)} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Icon name={info?.icon} size={size === 'hero' ? 72 : 44} className="text-ink/80" />
      )}
    </div>
  )
}

export function BuyerView() {
  const engine = useApp((state) => state.engine)
  const buyerId = useApp((state) => state.selectedBuyerId)
  const setSelectedBuyer = useApp((state) => state.setSelectedBuyer)
  const panel = useApp((state) => state.buyerPanel)
  const demoStep = useDemoStep()
  useEffect(() => {
    if (!embedded || demoStep?.role !== 'buyer') return
    useApp.setState((state) => ({
      buyerPanel: demoStep.buyerPanel ?? 'menu',
      selectedBuyerId: demoStep.buyerId ?? state.selectedBuyerId,
      cart: demoStep.cart ?? [],
      justPlaced: Boolean(demoStep.placed),
    }))
  }, [demoStep])
  const setBuyerPanel = useApp((state) => state.setBuyerPanel)
  const cart = useApp((state) => state.cart)
  const demoRunning = useApp((state) => state.demoRunning)
  const myOrders = engine.orders.filter((order) => order.buyerId === buyerId)
  const cartMeals = cart.reduce((sum, line) => sum + line.meals, 0)

  useEffect(() => {
    if (embedded) setBuyerPanel('menu')
  }, [setBuyerPanel])

  const buyerSelect = (
    <select
      className="mt-3 w-full rounded-full border-0 bg-cream px-4 py-2.5 text-sm font-bold text-ink"
      value={buyerId}
      disabled={demoRunning}
      onChange={(event) => setSelectedBuyer(event.target.value)}
    >
      {BUYERS.map((item) => (
        <option key={item.id} value={item.id} className="text-ink">
          Deliver to: {item.shortName}
        </option>
      ))}
    </select>
  )

  return (
    <AppShell
      role="buyer"
      appName="Yoake · Breakfast for teams"
      top={buyerSelect}
      tabs={[
        { id: 'menu', label: 'Menu', icon: 'home' },
        { id: 'cart', label: 'Cart', icon: 'cart', badge: cartMeals },
        { id: 'orders', label: 'Orders', icon: 'receipt', badge: myOrders.length },
      ]}
      active={panel}
      onTab={(id) => setBuyerPanel(id as 'menu' | 'cart' | 'orders')}
    >
      {engine.notices
        .filter((notice) => notice.kind === 'cancel' && notice.buyerId === buyerId)
        .map((notice) => (
          <p key={notice.id} className="mb-2 rounded-2xl bg-gold/30 px-3 py-2.5 text-sm">
            {notice.text}
          </p>
        ))}
      {panel === 'menu' && <Menu />}
      {panel === 'cart' && <Cart />}
      {panel === 'orders' && <Orders />}
    </AppShell>
  )
}

function Menu() {
  const engine = useApp((state) => state.engine)
  const [category, setCategory] = useState<MenuCategory>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const demoStep = useDemoStep()
  // In the demo video, open the dish the buyer tapped.
  useEffect(() => {
    if (embedded && demoStep?.role === 'buyer') setOpenId(demoStep.buyerDish ?? null)
  }, [demoStep])
  const cart = useApp((state) => state.cart)
  const cartMeals = cart.reduce((sum, line) => sum + line.meals, 0)
  const cartYen = cart.reduce((sum, line) => sum + (recipeById(line.recipeId)?.priceYen ?? 0) * line.meals, 0)
  const open = canOrder(engine)
  const latest = engine.feed[0]
  const dishes = RECIPES.map((recipe) => {
    const base = shownMeals(rawMeals(engine, recipe.id))
    const inCart = cart.find((line) => line.recipeId === recipe.id)?.meals ?? 0
    const shown = Math.max(0, shownMeals(rawMealsWithCart(engine, recipe.id, cart)) - inCart)
    return { recipe, shown, inCart, status: cardStatus(engine, recipe.id, base) }
  })
  const listed = dishes.filter((d) => category === 'all' || DISH_INFO[d.recipe.id]?.category === category)
  const ready = engine.cutOffApplied ? [] : listed.filter((d) => d.status === 'open')
  const waiting = engine.cutOffApplied ? [] : listed.filter((d) => d.status !== 'open')

  return (
    <div className="-mx-4 -mt-4 min-h-full bg-white px-4 pb-4 pt-3">
      {!open && (
        <p className="mb-3 rounded-xl bg-cream px-3 py-2 text-xs">
          {engine.cutOffApplied
            ? 'Ordering is closed for tonight. See you tomorrow from 17:00.'
            : 'Ordering opens at 17:00. Dishes unlock as stores send ingredients.'}
        </p>
      )}
      {latest && (
        <p key={latest.id} className="rise mb-3 flex items-center gap-2 text-xs text-muted">
          <span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-[#06c167]" />
          <span className="truncate">{latest.text}</span>
        </p>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
        {MENU_CATEGORIES.map((c) => (
          <button key={c.id} type="button" onClick={() => setCategory(c.id)} className="flex w-[68px] shrink-0 flex-col items-center gap-1">
            <span className={`grid h-14 w-14 place-items-center rounded-full ${category === c.id ? 'bg-ink text-white' : 'bg-cream text-ink'}`}><Icon name={c.icon} size={24} /></span>
            <span className={`text-[11px] leading-tight ${category === c.id ? 'font-semibold' : 'text-muted'}`}>{c.label}</span>
          </button>
        ))}
      </div>

      <h2 className="mt-3 text-lg font-bold">Ready to order</h2>
      <p className="text-xs text-muted">Cooked tonight from surplus at nearby stores · delivered 05:30–07:30</p>
      {ready.length === 0 && (
        <p className="mt-3 rounded-xl bg-cream px-3 py-4 text-center text-sm text-muted">
          {engine.cutOffApplied ? 'Tonight’s menu is closed. Track your order in the Orders tab.' : 'Nothing unlocked yet.'}
        </p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-3">
        {ready.map(({ recipe, shown, inCart }) => (
          <button
            key={recipe.id}
            type="button"
            data-testid={`recipe-${recipe.id}`}
            onClick={() => setOpenId(recipe.id)}
            className={`text-left ${engine.highlightIds.includes(recipe.id) ? 'rise' : ''}`}
          >
            <div className="relative">
              <DishArt id={recipe.id} />
              <span
                key={shown}
                className="meal-pop absolute bottom-2 left-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold shadow"
                data-testid={`meals-${recipe.id}`}
              >
                {shown} left{inCart > 0 && ` · ${inCart} in cart`}
              </span>
              {engine.highlightIds.includes(recipe.id) && (
                <span className="absolute left-2 top-2 rounded-full bg-[#06c167] px-2 py-0.5 text-[10px] font-bold text-white">NEW</span>
              )}
            </div>
            <p className="mt-1.5 text-sm font-semibold leading-tight">{recipe.name}</p>
            <p className="text-xs text-muted">{formatYen(recipe.priceYen)} · packs of 10</p>
          </button>
        ))}
      </div>

      {waiting.length > 0 && (
        <>
          <h2 className="mt-6 text-lg font-bold">Unlocks when ingredients arrive</h2>
          <ul className="mt-2 divide-y divide-line">
            {waiting.map(({ recipe, status }) => {
              const missing = missingFor(engine, recipe)
              return (
                <li key={recipe.id} className="flex items-center gap-3 py-2.5">
                  <div className="w-16 shrink-0">
                    <DishArt id={recipe.id} muted />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{recipe.name}</p>
                    <p className="text-xs text-muted">
                      {status === 'soldout' ? 'Sold out · ' : ''}
                      Needs{' '}
                      {missing.length
                        ? missing.map((m) => `${formatGrams(Math.ceil(m.short / 100) * 100)} more ${GROUP_NOUN[m.group]}`).join(', ')
                        : 'a little more'}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {cartMeals > 0 && (
        <button
          type="button"
          onClick={() => useApp.getState().setBuyerPanel('cart')}
          className="rise sticky bottom-20 mt-4 flex w-full items-center justify-between rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-lg"
        >
          <span>View cart · {cartMeals} meals</span>
          <span>{formatYen(cartYen)}</span>
        </button>
      )}

      {openId && (
        <DishSheet
          key={openId}
          id={openId}
          initialMeals={demoStep?.buyerDish === openId ? demoStep.dishMeals : undefined}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  )
}

function DishSheet({ id, initialMeals, onClose }: { id: string; initialMeals?: number; onClose: () => void }) {
  const engine = useApp((state) => state.engine)
  const addToCart = useApp((state) => state.addToCart)
  const formError = useApp((state) => state.formError)
  const recipe = recipeById(id)
  const cart = useApp((state) => state.cart)
  const inCart = cart.find((line) => line.recipeId === id)?.meals ?? 0
  const shown = Math.max(0, shownMeals(rawMealsWithCart(engine, id, cart)) - inCart)
  const [meals, setMeals] = useState(initialMeals ?? 10)
  const open = canOrder(engine)
  if (!recipe) return null
  const max = Math.max(10, shown)

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={onClose}>
      <div className="rise mx-auto w-full max-w-[440px] overflow-hidden rounded-t-3xl bg-white" onClick={(event) => event.stopPropagation()}>
        <div className="relative">
          <DishArt id={id} size="hero" />
          <button type="button" onClick={onClose} aria-label="Close" className="absolute left-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white text-lg shadow">
            ×
          </button>
        </div>
        <div className="p-4">
          <h3 className="text-xl font-bold">{recipe.name}</h3>
          <p className="text-sm">{formatYen(recipe.priceYen)} per meal</p>
          <p className="mt-1 text-sm text-muted">{DISH_INFO[id]?.blurb}</p>
          <p className="mt-2 text-xs text-muted">
            Allergens: {recipe.allergens.length ? recipe.allergens.join(', ') : 'none of the major ones'}
            {recipe.contains.length > 0 && ` · contains ${recipe.contains.join(', ')}`}
          </p>
          <p className="mt-3 flex items-center gap-2 text-sm">
            <span className="live-dot h-2 w-2 rounded-full bg-[#06c167]" />
            <b key={shown} className="meal-pop inline-block">
              {shown}
            </b>
            meals can be made right now
          </p>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex items-center rounded-full bg-cream">
              <button type="button" className="h-11 w-11 text-xl" disabled={meals <= 10} onClick={() => setMeals(meals - 10)}>
                −
              </button>
              <span className="w-10 text-center font-semibold tabular-nums">{meals}</span>
              <button type="button" className="h-11 w-11 text-xl" disabled={meals + 10 > max} onClick={() => setMeals(meals + 10)}>
                +
              </button>
            </div>
            <button
              type="button"
              disabled={!open || shown < 10}
              data-testid={`order-${id}`}
              onClick={() => {
                addToCart(id, meals)
                if (!useApp.getState().formError) onClose()
              }}
              className="h-11 flex-1 rounded-full bg-ink font-semibold text-white disabled:opacity-40"
            >
              {open ? `Add ${meals} · ${formatYen(recipe.priceYen * meals)}` : 'Ordering closed'}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-muted">Sold in packs of 10 so the kitchen can batch-cook.</p>
          {formError && <p className="mt-1 text-sm font-semibold text-persimmon">{formError}</p>}
        </div>
      </div>
    </div>
  )
}

function Choice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; label: string; detail: string }[]
  value: T
  onChange: (id: T) => void
}) {
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-white">
      {options.map((option) => (
        <label key={option.id} className="flex cursor-pointer items-start gap-3 px-3 py-2.5">
          <input type="radio" className="mt-1 accent-black" checked={value === option.id} onChange={() => onChange(option.id)} />
          <span>
            <span className="block text-sm font-semibold">{option.label}</span>
            <span className="block text-xs text-muted">{option.detail}</span>
          </span>
        </label>
      ))}
    </div>
  )
}

function Cart() {
  const cart = useApp((state) => state.cart)
  const setCartMeals = useApp((state) => state.setCartMeals)
  const checkout = useApp((state) => state.checkout)
  const fulfilment = useApp((state) => state.fulfilment)
  const payment = useApp((state) => state.payment)
  const setCheckout = useApp((state) => state.setCheckout)
  const setBuyerPanel = useApp((state) => state.setBuyerPanel)
  const formError = useApp((state) => state.formError)
  const demoRunning = useApp((state) => state.demoRunning)
  const engine = useApp((state) => state.engine)
  const subtotal = cart.reduce((sum, line) => sum + (recipeById(line.recipeId)?.priceYen ?? 0) * line.meals, 0)
  const meals = cart.reduce((sum, line) => sum + line.meals, 0)
  const deliveryFee = fulfilment === 'delivery' && meals > 0 && meals < 20 ? 500 : 0

  if (cart.length === 0) {
    return (
      <div className="py-10 text-center">
        <Icon name="cart" size={40} className="mx-auto text-muted" />
        <p className="mt-2 font-semibold">Your cart is empty</p>
        <button type="button" onClick={() => setBuyerPanel('menu')} className="mt-3 rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white">
          Browse the menu
        </button>
      </div>
    )
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        checkout()
      }}
    >
      <div>
        <h3 className="text-lg font-bold">Your order</h3>
        <ul className="mt-1 divide-y divide-line">
          {cart.map((line) => {
            const recipe = recipeById(line.recipeId)
            const shown = shownMeals(rawMealsWithCart(engine, line.recipeId, cart))
            if (!recipe) return null
            return (
              <li key={line.recipeId} className="flex items-center gap-3 py-2">
                <DishThumb id={recipe.id} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{recipe.name}</p>
                  <p className="text-xs text-muted">{formatYen(recipe.priceYen * line.meals)}</p>
                </div>
                <div className="flex items-center rounded-full bg-paper text-sm">
                  <button type="button" className="h-8 w-8" disabled={demoRunning} onClick={() => setCartMeals(line.recipeId, line.meals - 10)}>
                    −
                  </button>
                  <span className="w-7 text-center tabular-nums">{line.meals}</span>
                  <button
                    type="button"
                    className="h-8 w-8"
                    disabled={demoRunning || line.meals + 10 > shown}
                    onClick={() => setCartMeals(line.recipeId, line.meals + 10)}
                  >
                    +
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      <div>
        <h3 className="mb-1.5 text-sm font-bold">How do you get it?</h3>
        <Choice options={FULFILMENT} value={fulfilment} onChange={(id) => setCheckout({ fulfilment: id })} />
      </div>
      <div>
        <h3 className="mb-1.5 text-sm font-bold">Payment</h3>
        <Choice options={PAYMENTS} value={payment} onChange={(id) => setCheckout({ payment: id })} />
      </div>
      <div className="space-y-1 text-sm">
        <p className="flex justify-between">
          <span>Subtotal · {meals} meals</span>
          <span>{formatYen(subtotal)}</span>
        </p>
        <p className="flex justify-between">
          <span>Delivery</span>
          <span>{deliveryFee ? formatYen(deliveryFee) : 'Free'}</span>
        </p>
        <p className="flex justify-between text-base font-bold">
          <span>Total</span>
          <span>{formatYen(subtotal + deliveryFee)}</span>
        </p>
      </div>
      {formError && <p className="text-sm font-semibold text-persimmon">{formError}</p>}
      <button type="submit" disabled={demoRunning} className="min-h-12 w-full rounded-full bg-ink font-semibold text-white">
        Place order · {formatYen(subtotal + deliveryFee)}
      </button>
      <p className="text-center text-[11px] text-muted">If a store comes in short at closing, we release the hold and you pay nothing.</p>
    </form>
  )
}

function Orders() {
  const buyerId = useApp((state) => state.selectedBuyerId)
  const allOrders = useApp((state) => state.engine.orders)
  const orders = allOrders.filter((order) => order.buyerId === buyerId)
  const steps = ['held', 'confirmed', 'cooked', 'delivered']
  const justPlaced = useApp((state) => state.justPlaced)
  const latest = orders[orders.length - 1]
  const latestRecipe = latest ? recipeById(latest.recipeId) : undefined
  const buyer = BUYERS.find((row) => row.id === buyerId)
  return (
    <div className="space-y-3">
      {justPlaced && latest && latestRecipe && (
        <section className="rise overflow-hidden rounded-3xl bg-white shadow-lg ring-1 ring-line" data-testid="order-placed">
          <div className="relative">
            <DishArt id={latest.recipeId} size="hero" />
            <span className="absolute left-3 top-3 rounded-full bg-[#06c167] px-3 py-1 text-sm font-bold text-white">✓ Order placed</span>
          </div>
          <div className="p-4">
            <p className="text-lg font-bold">
              {latest.meals} × {latestRecipe.name}
            </p>
            <p className="text-sm">{formatYen(latestRecipe.priceYen * latest.meals)}</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li>💳 {latest.payment === 'invoice' ? 'Invoice at month end' : 'Card held now'} · charged at 22:00 only if we can cook it</li>
              <li>🌙 Cooked tonight from surplus at nearby stores</li>
              <li>
                🚚 {latest.fulfilment === 'pickup' ? 'Pickup at the hub kitchen' : `Delivered 05:30–07:30 to ${buyer?.dropAddress ?? 'your site'}`}
              </li>
            </ul>
          </div>
        </section>
      )}
      {orders.length === 0 && <p className="py-10 text-center text-sm text-muted">No orders yet.</p>}
      {orders.some((order) => order.status === 'held') && (
        <p className="rounded-2xl bg-cream px-3 py-2.5 text-xs leading-relaxed">
          <b>What happens next:</b> at 22:00 we confirm and charge. If a store comes in short, we release the hold and tell you here.
          Breakfast arrives 05:30–07:30 at {BUYERS.find((buyer) => buyer.id === buyerId)?.dropAddress}.
        </p>
      )}
      {orders.map((order) => {
        const recipe = recipeById(order.recipeId)
        const at = steps.indexOf(order.status)
        return (
          <article key={order.id} className="rounded-2xl border border-line bg-white p-3">
            <div className="flex items-center gap-3">
              <DishThumb id={order.recipeId} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{recipe?.name}</p>
                <p className="text-xs text-muted">
                  {order.meals} meals · {formatYen((recipe?.priceYen ?? 0) * order.meals)} · {order.fulfilment === 'pickup' ? 'Pickup' : 'Delivery'} ·{' '}
                  {order.payment === 'invoice' ? 'Invoice' : 'Card'}
                </p>
              </div>
            </div>
            {order.status === 'cancelled' ? (
              <p className="mt-2 text-sm font-semibold text-persimmon">Cancelled · not charged</p>
            ) : (
              <div className="mt-3 grid grid-cols-4 gap-1 text-center text-[10px]">
                {['On hold', 'Confirmed', 'Cooked', 'Delivered'].map((label, index) => (
                  <div key={label}>
                    <div className={`h-1 rounded ${index <= at ? 'bg-[#06c167]' : 'bg-line'}`} />
                    <p className={`mt-1 ${index <= at ? 'font-semibold' : 'text-muted'}`}>{label}</p>
                  </div>
                ))}
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
