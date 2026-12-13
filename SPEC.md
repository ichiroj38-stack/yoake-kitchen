# Yoake Kitchen — prototype spec (for Cursor)

> Put this file at the repo root. Build exactly what is described here. When something is unclear, choose the simplest option that keeps the main demo flow working.

## 0. Context in 5 lines

- Hackathon case: a Kansai supermarket chain (Yamabuki, fictional) throws away food worth more than its profit. The only tool stores have for unsold food is the discount sticker.
- Our idea: before closing, stores register surplus **raw ingredients and bread**. The platform turns the live ingredient pool into a **live menu with orderable quantities**. Business buyers (factories, university sports clubs, dorms, offices) **pre-order tomorrow morning's meals**. Yamabuki's idle in-store kitchen cooks **only what was sold**, overnight, as a ghost kitchen, and delivers at 05:30–07:30.
- Nothing is discounted and nothing is taken off the shelf early: items stay on sale until closing, so there is no cannibalisation of full-price sales.
- Roles: Yamabuki = maker and seller. We = platform (commission 27%).
- UI language: **English**. Currency: JPY (¥), no decimals.

## 1. Judging rubric (build for this)

| Criterion | Points | What it means for the build |
|---|---|---|
| Case adherence | 25 | Show the case numbers on the impact dashboard (kg rescued, ¥ created, incineration fee avoided). |
| Innovation | 20 | The "live menu that grows as stores register" is the signature moment. Make it visible. |
| Technical | 20 | Working engine (real calculations, reservations, sold-out, shortfall handling), AI forecast computed from data, deployed URL. |
| User experience | 15 | Clean, distinctive, mobile-friendly buyer view. One-tap actions. |
| Presentation | 15 | An **autoplay demo mode** for the video and for judges scanning a QR code. |
| Personal preference | 5 | Buyer view should feel like an app people would use daily. |

Deliverables: public GitHub repo + live URL (GitHub Pages) + demo video or QR in slides. **Deadline: 17:15 today.**

## 2. Tech stack (no backend)

- Vite + React + TypeScript + Tailwind CSS.
- State: Zustand store, persisted to `localStorage`.
- Cross-window "real-time" sync with `BroadcastChannel` (open Store view and Buyer view in two windows on the same laptop; changes appear instantly in both). No server.
- Deploy: GitHub Pages via GitHub Actions (set `base` in `vite.config.ts` to `/<repo-name>/`).
- No external API keys. No real payments.

## 3. App layout

Top bar (always visible):
- App name "Yoake Kitchen" + tagline "Tonight's surplus, tomorrow's breakfast".
- **Role switcher**: `Store` · `Buyer` · `Kitchen` · `Impact`.
- **Simulated clock** with buttons: `16:00 Pre-register`, `21:00 Closing`, `22:00 Order cut-off`, `04:00 Cooking done`, `07:30 Delivered`. The clock gates what each role can do (see section 6).
- `Run demo` button (autoplay, section 8) and `Reset` button.

Routes can be simple tabs; also support `?role=buyer` in the URL so a QR code can open the buyer view directly.

## 4. Data model

```ts
type Group = 'potato' | 'onion' | 'carrot' | 'cabbage' | 'leafy' | 'tomato'
           | 'chicken' | 'pork' | 'salmon' | 'bread';

interface Store { id: string; name: string; isHub: boolean }

interface SurplusLot {
  id: string; storeId: string; group: Group; itemName: string;   // e.g. "May Queen potatoes"
  preKg: number;            // registered at 16:00
  confirmedKg: number | null; // registered at closing; null until then
  expiry: string;           // ISO date
  reservedG: number;        // grams reserved by orders
}

interface Recipe {
  id: string; name: string; priceYen: number;
  needs: { group: Group; grams: number }[];  // per meal
  pantry: string[];          // always available: rice, eggs, flour, seasoning, oil, milk
  allergens: string[];       // Japan mandatory 8 when present: wheat, egg, milk, shrimp, crab, walnut, buckwheat, peanut
  contains: string[];        // e.g. chicken, pork, salmon, soybean
  steps: string[];           // 3–5 short English cooking steps
}

interface Buyer { id: string; name: string; type: 'factory' | 'club' | 'dorm' | 'office'; dropAddress: string }

interface Order {
  id: string; buyerId: string; recipeId: string; meals: number;  // multiples of 10
  status: 'held' | 'confirmed' | 'cancelled' | 'cooked' | 'delivered';
  paymentStatus: 'authorized' | 'captured' | 'released';
  createdAt: string; allocations: { lotId: string; grams: number }[];
}
```

## 5. Seed data

Stores: `Store A – Toyonaka`, `Store B – Suita`, `Store C – Sakai`, `Store D – Amagasaki`, `Hub – Sakai Main (kitchen)`. The hub is also a supplier.

Buyers: `Kansai Precision Factory (night shift + morning)` (factory), `Osaka Univ. Baseball Club` (club), `Minoh International Dorm` (dorm), `Umeda Logistics Office` (office).

Recipes (prices are assumptions):

| Recipe | ¥ | Needs per meal (g) | Allergens | Contains |
|---|---|---|---|---|
| Chicken curry rice | 400 | potato 80, onion 50, carrot 40, chicken 60 | wheat | chicken, soybean |
| Nikujaga bento | 420 | potato 100, onion 50, pork 50 | wheat | pork, soybean |
| Ginger pork bowl | 420 | pork 80, onion 40, cabbage 40 | wheat | pork, soybean |
| Tomato risotto | 360 | tomato 100, onion 30 | milk | – |
| Salmon onigiri ×2 + miso soup | 320 | salmon 40, leafy 30 | – | salmon, soybean |
| Salmon & cabbage bento | 420 | salmon 60, cabbage 60, carrot 20 | – | salmon, soybean |
| Veggie minestrone | 300 | tomato 50, carrot 30, cabbage 40, onion 30 | – | – |
| French toast box | 300 | bread 120 | wheat, egg, milk | – |
| Chicken sandwich box | 380 | bread 100, chicken 40, leafy 20, tomato 40 | wheat, egg | chicken |

Default surplus that each store pre-registers in the demo (kg): spread across groups so that **potato, onion and chicken are shared by several recipes** (this makes recipes compete and makes "sold out" happen). Total around 25–40 kg per store.

## 6. Core engine (must be real logic, not hard-coded)

1. **Sellable kg per lot** = `confirmedKg` if confirmed, else `preKg × sellableRatio(storeId, group)` (section 7).
2. **Available grams per group** = Σ(sellable kg × 1000) − Σ reservedG over lots of that group, excluding lots whose expiry is before the cooking date (next day). Expired lots are rejected at registration with an inline error: "Use-by date must be tomorrow or later".
3. **Capacity per recipe** = floor(min over needs of availableGrams(group) / grams). Show in lots of 10. If capacity < 10, show the card as `Sold out` (if anything was ordered before) or `Waiting for ingredients`.
4. **Ordering** (Buyer, 17:00–22:00): meals in multiples of 10. On order, allocate grams from lots of each needed group, **earliest expiry first**, and increase `reservedG`. Every other recipe's capacity updates immediately (shared ingredients compete). Payment = `authorized` (mock card form, prefilled test card, no validation beyond non-empty).
5. **Closing (21:00)**: stores enter `confirmedKg`. If a lot's confirmed grams < its reserved grams:
   a. move the shortfall to other lots of the same group (any store), else
   b. cancel the most recent affected orders, set payment `released`, and show a notice to that buyer: "Sorry, not enough ingredients tonight. Your card was not charged."
6. **Cut-off (22:00)**: lock ordering. Held orders → `confirmed`, payment → `captured`. Generate the kitchen plan. Unreserved grams → "To feed recycler" (kg).
7. **Cooking done (04:00)** → orders `cooked`; **07:30** → `delivered`.

## 7. The "AI" part: surplus realisation forecast

Problem: at 16:00 a store only *expects* surplus. Some of it sells at full price before closing. If we sell 100% of the 16:00 estimate, we over-promise.

Build it as a real calculation on simulated history:
- Generate 28 days of history per store × group: `preKg` and `confirmedKg` (confirmed = pre × random ratio between 0.6 and 1.0, seeded so it is stable).
- `sellableRatio(store, group)` = the **10th percentile** of `confirmed / pre` over the history (so we over-promise on at most ~1 day in 10). If fewer than 14 days of history exist, use the default **0.73** (= 1 − the case's ±27% forecast error).
- Show it in the Store view next to each lot ("AI forecast: 78% of tonight's estimate will remain at closing · P10 of last 28 days") and in the Impact view as a small chart (history ratios with the P10 line).
- After closing, append tonight's actual ratio to the history so the forecast updates (show "Forecast updated").

## 8. Screens

**Store** (mobile-first; one store selected at a time via a dropdown):
- List of groups with an item name, kg input, expiry date, `Pre-register` button. Big, one-tap. Show "Staff time today: ~3 min" estimate.
- At 21:00: same list switches to `Confirm actual kg`.
- Footer: kg registered today, ¥ incineration fee avoided (kg × ¥95).

**Buyer** (the hero screen; must look great on a phone):
- Buyer selector. Header: "Tomorrow's breakfast · delivered 05:30–07:30".
- Live menu cards: name, price, allergen chips, **"42 meals left"** counter that animates when it changes, `+10` / `−10` stepper, `Order` button. New dishes appear with a subtle highlight ("New: Ginger pork bowl just became available from Store C").
- Sold-out cards greyed out with "Sold out — more may appear as stores register".
- Cart → mock checkout (card on hold until 22:00) → My orders list with status and payment status.
- Live activity feed: "Store B registered 12 kg of cabbage", "Umeda Logistics ordered 30 × Curry".

**Kitchen** (desktop):
- Before 22:00: "Orders close at 22:00" + live order count.
- After 22:00: production plan table (recipe, meals, ingredients needed by group and by source store = pick list), recipe steps, and **printable labels** (one per recipe: name, ingredients, allergens, use-by = delivery date, "Keep at 10°C or below", "Maker: Yamabuki Retail Holdings, Sakai Main kitchen", "Platform: Yoake Kitchen", source stores). Use `window.print()` with a print stylesheet.
- Mock temperature log: collection temperature per store (random 3–8°C), flag anything above 10°C.

**Impact** (for the pitch; numbers update live):
- Tiles: kg rescued, meals sold, gross sales (¥), Yamabuki share (73%), platform fee (27%), incineration fee avoided (kg × ¥95), kg sent to feed recycler.
- Small line "Scaled to 85 stores: ~¥150m per year for Yamabuki (assumption-based)".
- The AI forecast chart from section 7.

## 9. Autoplay demo mode (`Run demo`)

A scripted sequence (~60–90 s) that drives the real store (no fake screens), with a caption bar describing each step. Use it for the demo video and for judges.
1. 16:00 — Store A pre-registers → menu cards appear on Buyer view.
2. Stores B and C pre-register → more dishes appear, counts rise.
3. 18:30 — Factory orders 30 × Curry; Club orders 40 × Ginger pork → counts drop; Nikujaga drops too (shared potatoes/onions).
4. 19:30 — Dorm orders until Tomato risotto is sold out.
5. 20:00 — Store D registers → Tomato risotto comes back.
6. 21:00 — Closing: Store B confirms less cabbage than expected → engine reallocates from Store C; show notice.
7. 22:00 — Cut-off → Kitchen plan and labels appear.
8. 07:30 — Delivered → Impact tiles count up.

## 10. Milestones (time-box them)

1. Scaffold, Tailwind, store, seed data, role tabs, clock (30 min)
2. Engine + Store view + Buyer view with live capacity and ordering (60 min)
3. Closing / shortfall / cut-off + Kitchen plan + labels (45 min)
4. AI forecast + Impact view (30 min)
5. BroadcastChannel sync, autoplay demo, mobile polish, GitHub Pages deploy, README with live URL (45 min)

Cut order if time runs short: temperature log → BroadcastChannel → forecast chart (keep the number) → labels print styling. **Never cut**: live capacity, ordering, sold-out, cut-off → kitchen plan, autoplay demo, deployment.

## 11. README (for verification)

Include: one-line pitch, live URL, how to run locally (`npm i && npm run dev`), screenshots, the demo flow, the list of assumptions (prices, recipe grams, ¥95/kg incineration, 27% commission, 73% default ratio from the case's ±27% forecast error), and "all data is simulated".
