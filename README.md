# Yoake Kitchen

Tonight's surplus, tomorrow's breakfast. Stores register unsold ingredients at closing, business buyers pre-order the meals those ingredients can make, and Yamabuki's idle kitchen cooks only what sold.

Live demo: https://yoake.hitotsunomichi.com/ shows the three apps side by side on one shared night. Each app also runs on its own: store https://yoake.hitotsunomichi.com/store, buyers https://yoake.hitotsunomichi.com/order, kitchen https://yoake.hitotsunomichi.com/kitchen. State is shared through a Cloudflare Durable Object (`worker/index.js`) with versioned writes, so the same ingredients are never sold twice. Deploy with `npm run build && npx wrangler deploy`.

All data is simulated. There are no real payments, kitchens, or deliveries.

## Run locally

From this folder:

```bash
npm i
npm run dev
```

`npm test` checks the reservation engine and the scripted demo. `npm run build` type-checks with strict TypeScript and builds. GitHub Actions runs both on every push.

## Screenshot

The 22:00 cut-off: payments are captured and the kitchen gets its prep sheet and allergen labels.

![Three apps at the 22:00 cut-off](docs/demo-cutoff.jpg)

## Demo flow

Open https://yoake.hitotsunomichi.com/?host=1 on the presenter's laptop and press **Run demo**. It takes about 100 seconds; the phone being used lights up, a tap bubble shows what was pressed, and a caption explains each step. It walks through the real screens: the store's surplus list, its confirm sheet and the done sheet; the buyer's dish photo sheet, cart and order confirmation; the kitchen's orders, receiving and packing.

1. 16:00 — Store view: stores log tonight's likely leftovers from a per-category list pre-filled from stock data. Only 73% (a forecast cap) is offered for sale, so we never oversell, and the buyer menu updates instantly.
2. 18:30 — Buyer view: a factory orders 50 curries. Those ingredients are locked, every recipe sharing them drops, and dishes under 10 portions are hidden.
3. 19:30–20:00 — A dorm orders Tomato risotto until it sells out; another store logs surplus and it comes back.
4. 21:00 — Closing count in packs. A short store is covered from another store automatically.
5. 22:00 — Cut-off. Payments are captured and the kitchen prints the prep sheet and allergen labels.
6. 23:00 — Crates are weighed. A store 14% short is flagged and paid only for what arrived.
7. 01:30–05:30 — Cooking, chilling, packing per buyer, dispatch.
8. 07:30 — Delivered. Meals sold, revenue to Yamabuki, waste avoided.

## Security and data

- No real people, companies, payments or personal data. Names and addresses are fictional.
- Food photos are free Unsplash photos (Unsplash License), loaded from Unsplash's image CDN. They illustrate the dishes; they are not Yamabuki's food.
- No accounts: anyone with the link can act as any store or buyer on one shared demo night. A real rollout would put staff sign-in and company accounts in front of this.
- The server accepts only versioned writes under 900 KB, so two people cannot sell the same ingredients twice.
- Presenter mode: only a browser that opened `/?host=1` sees Run demo, Reset and the clock controls, and Reset asks first. Everyone else watches. This prevents accidents; it is not access control.
- In this demo each browser runs the engine and the server stores the result. A real rollout would run the same engine (`src/engine.ts`) on the server and check every order there, so a modified client could not change stock or prices.

## Assumptions

- Recipe prices and grams per meal are planning assumptions, not Yamabuki's costs.
- Incineration is ¥95 per kg.
- The platform commission is 27%. Yamabuki keeps 73%.
- Before 14 days of history, the sellable ratio defaults to 0.73, from the case's ±27% forecast error. With 28 seeded days, the app uses the 10th percentile instead (78% in the seed).
- The "scaled to 85 stores: ~¥150m per year" line is an assumption for the pitch, not a calculation from tonight's orders.
- Collection temperatures are a mock log between 3°C and 8°C. Anything above 10°C would be flagged.
- Checkout is simulated: there is no card form, no card details are collected or stored, and nothing is charged.
