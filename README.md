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

The app is the `yoake` project. `npm test` checks the reservation engine and the scripted demo.

## Screenshots

![Store closing list](docs/store.png)

![Buyer live menu](docs/buyer.png)

![Kitchen plan and labels](docs/kitchen.png)

![Impact](docs/impact.png)

## Demo flow

Press **Run demo**. It takes about 78 seconds and drives the real store:

1. 16:00 — Store A pre-registers and menu cards appear.
2. Stores B and C pre-register. More dishes appear and counts rise.
3. 18:30 — The factory orders 30 × Curry. The club orders 40 × Ginger pork. Nikujaga drops because they share potatoes, onions, and pork.
4. 19:30 — The dorm orders Tomato risotto until it sells out.
5. 20:00 — Store D registers and Tomato risotto comes back.
6. 21:00 — Store B confirms less cabbage than orders had reserved. The shortfall moves to Store C.
7. 22:00 — Ordering locks, card holds are captured, and the kitchen plan and labels appear.
8. 07:30 — Orders are delivered and the impact tiles count up.

Open Store and Buyer in two windows on the same laptop. Registrations and orders show up in both via `BroadcastChannel`.

## Assumptions

- Recipe prices and grams per meal are planning assumptions, not Yamabuki's costs.
- Incineration is ¥95 per kg.
- The platform commission is 27%. Yamabuki keeps 73%.
- Before 14 days of history, the sellable ratio defaults to 0.73, from the case's ±27% forecast error. With 28 seeded days, the app uses the 10th percentile instead (78% in the seed).
- The "scaled to 85 stores: ~¥150m per year" line is an assumption for the pitch, not a calculation from tonight's orders.
- Collection temperatures are a mock log between 3°C and 8°C. Anything above 10°C would be flagged.
- Card checkout is a simulated hold. The test number is prefilled and is not validated beyond being non-empty.
