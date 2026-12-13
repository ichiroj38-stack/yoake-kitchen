import type { Buyer, ClockId, Group, Recipe, Store } from './types'

export const TODAY = '2026-12-13'
export const COOKING_DATE = '2026-12-14'
export const DELIVERY_LABEL = '14 Dec 2026'
export const INCINERATION_YEN_PER_KG = 95
export const PLATFORM_FEE = 0.27
export const YAMABUKI_SHARE = 0.73

export const GROUPS: Group[] = [
  'potato',
  'onion',
  'carrot',
  'cabbage',
  'leafy',
  'tomato',
  'chicken',
  'pork',
  'salmon',
  'bread',
]

export const GROUP_TITLE: Record<Group, string> = {
  potato: 'Potato',
  onion: 'Onion',
  carrot: 'Carrot',
  cabbage: 'Cabbage',
  leafy: 'Leafy greens',
  tomato: 'Tomato',
  chicken: 'Chicken',
  pork: 'Pork',
  salmon: 'Salmon',
  bread: 'Bread',
}

export const GROUP_NOUN: Record<Group, string> = {
  potato: 'potatoes',
  onion: 'onions',
  carrot: 'carrots',
  cabbage: 'cabbage',
  leafy: 'leafy greens',
  tomato: 'tomatoes',
  chicken: 'chicken',
  pork: 'pork',
  salmon: 'salmon',
  bread: 'bread',
}

export const CLOCKS: { id: ClockId; label: string; button: boolean }[] = [
  { id: '16:00', label: '16:00 Pre-register', button: true },
  { id: '18:30', label: '18:30 Orders open', button: true },
  { id: '19:30', label: '19:30', button: false },
  { id: '20:00', label: '20:00', button: false },
  { id: '21:00', label: '21:00 Closing', button: true },
  { id: '22:00', label: '22:00 Order cut-off', button: true },
  { id: '04:00', label: '04:00 Cooking done', button: true },
  { id: '07:30', label: '07:30 Delivered', button: true },
]

export function clockRank(id: ClockId) {
  return CLOCKS.findIndex((clock) => clock.id === id)
}

export function dayLabel(clock: ClockId) {
  return clock === '04:00' || clock === '07:30' ? 'Mon 14 Dec' : 'Sun 13 Dec'
}

export function phaseBlurb(clock: ClockId) {
  switch (clock) {
    case '16:00':
      return 'Pre-register'
    case '18:30':
    case '19:30':
    case '20:00':
      return 'Orders open'
    case '21:00':
      return 'Closing · orders still open'
    case '22:00':
      return 'Orders locked'
    case '04:00':
      return 'Cooking done'
    case '07:30':
      return 'Delivered'
  }
}

export const STORES: Store[] = [
  { id: 'a', name: 'Yamabuki Toyonaka', shortName: 'Toyonaka store', isHub: false, address: '1-4 Hotarugaike, Toyonaka · back door on the north side' },
  { id: 'b', name: 'Yamabuki Suita', shortName: 'Suita store', isHub: false, address: '2-9 Esaka-cho, Suita · loading bay 2' },
  { id: 'c', name: 'Yamabuki Takatsuki', shortName: 'Takatsuki store', isHub: false, address: '3-1 Joshi-cho, Takatsuki · staff entrance' },
  { id: 'd', name: 'Yamabuki Amagasaki', shortName: 'Amagasaki store', isHub: false, address: '5-7 Shioe, Amagasaki · back door by the car park' },
  { id: 'hub', name: 'Yamabuki Sakai Main (hub kitchen)', shortName: 'Sakai hub', isHub: true, address: '1-1 Mikuni-ga-oka, Sakai · kitchen dock' },
]

export const BUYERS: Buyer[] = [
  {
    id: 'factory',
    name: 'Kansai Precision Factory (night shift + morning)',
    shortName: 'Kansai Precision',
    type: 'factory',
    dropAddress: '2-18 Takara-machi, Amagasaki',
  },
  {
    id: 'club',
    name: 'Osaka Univ. Baseball Club',
    shortName: 'Baseball Club',
    type: 'club',
    dropAddress: 'Osaka University Toyonaka campus, clubhouse',
  },
  {
    id: 'dorm',
    name: 'Minoh International Dorm',
    shortName: 'Minoh Dorm',
    type: 'dorm',
    dropAddress: '3-12 Makiochi, Minoh',
  },
  {
    id: 'office',
    name: 'Umeda Logistics Office',
    shortName: 'Umeda Logistics',
    type: 'office',
    dropAddress: 'Grand Front, 4-20 Ofuka-cho, Kita-ku, Osaka',
  },
]

export const RECIPES: Recipe[] = [
  {
    id: 'curry',
    name: 'Chicken curry rice',
    shortName: 'Curry',
    priceYen: 400,
    needs: [
      { group: 'potato', grams: 80 },
      { group: 'onion', grams: 50 },
      { group: 'carrot', grams: 40 },
      { group: 'chicken', grams: 60 },
    ],
    pantry: ['rice', 'seasoning', 'oil'],
    allergens: ['wheat'],
    contains: ['chicken', 'soybean'],
    steps: [
      'Dice potato, onion, and carrot. Cut chicken into bites.',
      'Brown chicken, then soften onion and carrot in the same pot.',
      'Simmer with potato until just tender. Stir in curry roux.',
      'Hold hot, then portion over rice into labeled trays.',
    ],
  },
  {
    id: 'nikujaga',
    name: 'Nikujaga bento',
    shortName: 'Nikujaga',
    priceYen: 420,
    needs: [
      { group: 'potato', grams: 100 },
      { group: 'onion', grams: 50 },
      { group: 'pork', grams: 50 },
    ],
    pantry: ['seasoning', 'oil'],
    allergens: ['wheat'],
    contains: ['pork', 'soybean'],
    steps: [
      'Slice pork, onion, and potato.',
      'Sear pork, then sweat the onion.',
      'Add potato and simmer in soy, sugar, and stock until glazed.',
      'Cool quickly and pack with rice.',
    ],
  },
  {
    id: 'ginger',
    name: 'Ginger pork bowl',
    shortName: 'Ginger pork',
    priceYen: 420,
    needs: [
      { group: 'pork', grams: 80 },
      { group: 'onion', grams: 40 },
      { group: 'cabbage', grams: 40 },
    ],
    pantry: ['rice', 'seasoning', 'oil'],
    allergens: ['wheat'],
    contains: ['pork', 'soybean'],
    steps: [
      'Shred cabbage and slice onion and pork.',
      'Stir-fry pork, then onion, with ginger and soy.',
      'Wilt cabbage at the end so it stays crisp.',
      'Portion over rice and chill the trays to 10°C.',
    ],
  },
  {
    id: 'risotto',
    name: 'Tomato risotto',
    shortName: 'Tomato risotto',
    priceYen: 360,
    needs: [
      { group: 'tomato', grams: 100 },
      { group: 'onion', grams: 30 },
    ],
    pantry: ['rice', 'milk', 'seasoning'],
    allergens: ['milk'],
    contains: [],
    steps: [
      'Chop tomato and onion.',
      'Sweat onion, toast the rice, then add tomato.',
      'Ladle in hot stock and finish with milk.',
      'Spread thin in trays so it cools fast.',
    ],
  },
  {
    id: 'onigiri',
    name: 'Salmon onigiri ×2 + miso soup',
    shortName: 'Salmon onigiri',
    priceYen: 320,
    needs: [
      { group: 'salmon', grams: 40 },
      { group: 'leafy', grams: 30 },
    ],
    pantry: ['rice', 'seasoning'],
    allergens: [],
    contains: ['salmon', 'soybean'],
    steps: [
      'Flake salmon and blanch leafy greens.',
      'Season warm rice and shape two onigiri around the salmon.',
      'Simmer miso soup with the greens.',
      'Pack soup and rice separately.',
    ],
  },
  {
    id: 'salmon-bento',
    name: 'Salmon & cabbage bento',
    shortName: 'Salmon bento',
    priceYen: 420,
    needs: [
      { group: 'salmon', grams: 60 },
      { group: 'cabbage', grams: 60 },
      { group: 'carrot', grams: 20 },
    ],
    pantry: ['rice', 'seasoning'],
    allergens: [],
    contains: ['salmon', 'soybean'],
    steps: [
      'Salt salmon and grill until just cooked.',
      'Shred cabbage and carrot and dress lightly.',
      'Pack rice, salmon, and the salad in one tray.',
      'Label and hold at or below 10°C.',
    ],
  },
  {
    id: 'minestrone',
    name: 'Veggie minestrone',
    shortName: 'Minestrone',
    priceYen: 300,
    needs: [
      { group: 'tomato', grams: 50 },
      { group: 'carrot', grams: 30 },
      { group: 'cabbage', grams: 40 },
      { group: 'onion', grams: 30 },
    ],
    pantry: ['seasoning', 'oil'],
    allergens: [],
    contains: [],
    steps: [
      'Dice onion, carrot, cabbage, and tomato.',
      'Sweat onion and carrot in oil.',
      'Add cabbage, tomato, and water. Simmer until soft.',
      'Cool in shallow pans, then ladle into jars.',
    ],
  },
  {
    id: 'toast',
    name: 'French toast box',
    shortName: 'French toast',
    priceYen: 300,
    needs: [{ group: 'bread', grams: 120 }],
    pantry: ['egg', 'milk'],
    allergens: ['wheat', 'egg', 'milk'],
    contains: [],
    steps: [
      'Slice the bread thick.',
      'Dip in egg and milk.',
      'Griddle until set in the center.',
      'Cool on racks and box two slices.',
    ],
  },
  {
    id: 'sandwich',
    name: 'Chicken sandwich box',
    shortName: 'Chicken sandwich',
    priceYen: 380,
    needs: [
      { group: 'bread', grams: 100 },
      { group: 'chicken', grams: 40 },
      { group: 'leafy', grams: 20 },
      { group: 'tomato', grams: 40 },
    ],
    pantry: ['egg', 'seasoning'],
    allergens: ['wheat', 'egg'],
    contains: ['chicken'],
    steps: [
      'Cook chicken and slice it thin.',
      'Slice tomato and wash the leaves.',
      'Spread egg dressing on the bread.',
      'Stack, cut, and wrap.',
    ],
  },
]

const PRE_KG: Record<string, Record<Group, number>> = {
  a: { potato: 6, onion: 4, carrot: 2.5, cabbage: 2, leafy: 1.5, tomato: 0.5, chicken: 3, pork: 3, salmon: 2, bread: 2 },
  b: { potato: 5, onion: 4, carrot: 2, cabbage: 4, leafy: 1.2, tomato: 0.7, chicken: 2.5, pork: 4, salmon: 2, bread: 2 },
  c: { potato: 5, onion: 3.5, carrot: 2, cabbage: 3, leafy: 1, tomato: 2.7, chicken: 2.5, pork: 3, salmon: 1.5, bread: 2 },
  d: { potato: 5, onion: 3, carrot: 2, cabbage: 2, leafy: 1.5, tomato: 3, chicken: 2, pork: 2, salmon: 2, bread: 3.5 },
  hub: { potato: 4, onion: 3, carrot: 2, cabbage: 2, leafy: 2, tomato: 2, chicken: 3, pork: 3, salmon: 3, bread: 4 },
}

const ITEM_NAMES: Record<string, Record<Group, string>> = {
  a: {
    potato: 'May Queen potatoes',
    onion: 'Awaji onions',
    carrot: 'Kintoki carrots',
    cabbage: 'Spring cabbage',
    leafy: 'Komatsuna',
    tomato: 'Momotaro tomatoes',
    chicken: 'Chicken thigh',
    pork: 'Pork belly',
    salmon: 'Silver salmon',
    bread: 'Shokupan',
  },
  b: {
    potato: 'Danshaku potatoes',
    onion: 'Yellow onions',
    carrot: 'Carrots',
    cabbage: 'Winter cabbage',
    leafy: 'Spinach',
    tomato: 'Tomatoes',
    chicken: 'Chicken breast',
    pork: 'Pork loin',
    salmon: 'Atlantic salmon',
    bread: 'Table bread',
  },
  c: {
    potato: 'Kitaakari potatoes',
    onion: 'Onions',
    carrot: 'Chantenay carrots',
    cabbage: 'Cabbage',
    leafy: 'Lettuce',
    tomato: 'Ripe tomatoes',
    chicken: 'Minced chicken',
    pork: 'Sliced pork',
    salmon: 'Salmon fillet',
    bread: 'Sandwich bread',
  },
  d: {
    potato: 'Potatoes',
    onion: 'New onions',
    carrot: 'Carrots',
    cabbage: 'Green cabbage',
    leafy: 'Mizuna',
    tomato: 'Greenhouse tomatoes',
    chicken: 'Chicken',
    pork: 'Pork',
    salmon: 'Salmon',
    bread: 'Pullman bread',
  },
  hub: {
    potato: 'Kitchen potatoes',
    onion: 'Kitchen onions',
    carrot: 'Kitchen carrots',
    cabbage: 'Kitchen cabbage',
    leafy: 'Kitchen greens',
    tomato: 'Kitchen tomatoes',
    chicken: 'Kitchen chicken',
    pork: 'Kitchen pork',
    salmon: 'Kitchen salmon',
    bread: 'Kitchen bread',
  },
}

export function expiryFor(storeId: string, group: Group) {
  if (group !== 'cabbage') return '2026-12-16'
  if (storeId === 'b') return '2026-12-14'
  if (storeId === 'c') return '2026-12-15'
  if (storeId === 'a') return '2026-12-17'
  return '2026-12-16'
}

export function templateEntries(storeId: string) {
  return GROUPS.map((group) => ({
    storeId,
    group,
    itemName: ITEM_NAMES[storeId][group],
    preKg: PRE_KG[storeId][group],
    expiry: expiryFor(storeId, group),
  }))
}

export function collectionTemperatures() {
  const readings = [4.6, 3.8, 6.4, 5.1, 7.2]
  return STORES.map((store, index) => ({
    storeId: store.id,
    celsius: readings[index] ?? 5,
  }))
}

export const HISTORY_RATIOS = [
  0.72, 0.72, 0.78, 0.8, 0.81, 0.82, 0.83, 0.84, 0.85, 0.86, 0.87, 0.88, 0.89, 0.9, 0.91, 0.92, 0.93,
  0.94, 0.95, 0.96, 0.97, 0.98, 0.99, 1, 0.86, 0.9, 0.94, 0.97,
]

export function storeById(id: string) {
  return STORES.find((store) => store.id === id)
}

export function buyerById(id: string) {
  return BUYERS.find((buyer) => buyer.id === id)
}

export function recipeById(id: string) {
  return RECIPES.find((recipe) => recipe.id === id)
}

/* ---------- Standard item catalog shared by every store ---------- */

export type Category = 'produce' | 'meat' | 'bakery'

export interface CatalogUnit {
  id: string
  label: string
  kg: number
}

export interface CatalogItem {
  group: Group
  code: string
  name: string
  category: Category
  icon: string
  tint: string
  varieties: { code: string; name: string }[]
  units: CatalogUnit[]
}

const KG: CatalogUnit = { id: 'kg', label: 'kg', kg: 1 }

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'produce', label: 'Produce' },
  { id: 'meat', label: 'Meat & fish' },
  { id: 'bakery', label: 'Bakery' },
]

export const CATALOG: CatalogItem[] = [
  {
    group: 'potato', code: 'PRD-POT', name: 'Potato', category: 'produce', icon: 'potato', tint: '#f1dfb8',
    varieties: [
      { code: 'MQ', name: 'May Queen' }, { code: 'DS', name: 'Danshaku' }, { code: 'KA', name: 'Kitaakari' }, { code: 'XX', name: 'Other' },
    ],
    units: [KG, { id: 'bag', label: 'bag (1 kg)', kg: 1 }, { id: 'pc', label: 'piece (150 g)', kg: 0.15 }],
  },
  {
    group: 'onion', code: 'PRD-ONI', name: 'Onion', category: 'produce', icon: 'onion', tint: '#f3d9c4',
    varieties: [{ code: 'YL', name: 'Yellow' }, { code: 'AW', name: 'Awaji' }, { code: 'NW', name: 'New onion' }, { code: 'XX', name: 'Other' }],
    units: [KG, { id: 'bag', label: 'bag (1 kg)', kg: 1 }, { id: 'pc', label: 'piece (200 g)', kg: 0.2 }],
  },
  {
    group: 'carrot', code: 'PRD-CAR', name: 'Carrot', category: 'produce', icon: 'carrot', tint: '#f8d3b4',
    varieties: [{ code: 'RG', name: 'Regular' }, { code: 'KT', name: 'Kintoki' }, { code: 'CH', name: 'Chantenay' }],
    units: [KG, { id: 'bag', label: 'bag (500 g)', kg: 0.5 }, { id: 'pc', label: 'piece (150 g)', kg: 0.15 }],
  },
  {
    group: 'cabbage', code: 'PRD-CAB', name: 'Cabbage', category: 'produce', icon: 'cabbage', tint: '#d9ebcd',
    varieties: [{ code: 'WN', name: 'Winter' }, { code: 'SP', name: 'Spring' }, { code: 'GR', name: 'Green' }],
    units: [KG, { id: 'head', label: 'head (1.2 kg)', kg: 1.2 }, { id: 'half', label: 'half head (600 g)', kg: 0.6 }],
  },
  {
    group: 'leafy', code: 'PRD-LEF', name: 'Leafy greens', category: 'produce', icon: 'leafy', tint: '#d4ead6',
    varieties: [{ code: 'KM', name: 'Komatsuna' }, { code: 'SN', name: 'Spinach' }, { code: 'MZ', name: 'Mizuna' }, { code: 'LT', name: 'Lettuce' }],
    units: [KG, { id: 'bunch', label: 'bunch (250 g)', kg: 0.25 }],
  },
  {
    group: 'tomato', code: 'PRD-TOM', name: 'Tomato', category: 'produce', icon: 'tomato', tint: '#f6c9c0',
    varieties: [{ code: 'MT', name: 'Momotaro' }, { code: 'RG', name: 'Regular' }, { code: 'CT', name: 'Cherry' }],
    units: [KG, { id: 'pack', label: 'pack (600 g)', kg: 0.6 }, { id: 'pc', label: 'piece (200 g)', kg: 0.2 }],
  },
  {
    group: 'chicken', code: 'MT-CHK', name: 'Chicken', category: 'meat', icon: 'chicken', tint: '#f5dcc6',
    varieties: [{ code: 'TH', name: 'Thigh' }, { code: 'BR', name: 'Breast' }, { code: 'MN', name: 'Minced' }],
    units: [KG, { id: 'pack', label: 'pack (300 g)', kg: 0.3 }],
  },
  {
    group: 'pork', code: 'MT-PRK', name: 'Pork', category: 'meat', icon: 'pork', tint: '#f4cfd0',
    varieties: [{ code: 'BL', name: 'Belly' }, { code: 'LN', name: 'Loin' }, { code: 'SL', name: 'Sliced' }, { code: 'MN', name: 'Minced' }],
    units: [KG, { id: 'pack', label: 'pack (300 g)', kg: 0.3 }],
  },
  {
    group: 'salmon', code: 'FS-SAL', name: 'Salmon', category: 'meat', icon: 'salmon', tint: '#f7d4c2',
    varieties: [{ code: 'FL', name: 'Fillet' }, { code: 'SV', name: 'Silver' }, { code: 'AT', name: 'Atlantic' }],
    units: [KG, { id: 'pack', label: 'pack (250 g)', kg: 0.25 }],
  },
  {
    group: 'bread', code: 'BK-BRD', name: 'Bread', category: 'bakery', icon: 'bread', tint: '#efdcb9',
    varieties: [{ code: 'SH', name: 'Shokupan' }, { code: 'SW', name: 'Sandwich' }, { code: 'PL', name: 'Pullman' }],
    units: [KG, { id: 'loaf', label: 'loaf (400 g)', kg: 0.4 }],
  },
]

export function catalogFor(group: Group) {
  return CATALOG.find((item) => item.group === group) as CatalogItem
}

export const PICKUP_DATES = [
  { iso: '2026-12-13', label: 'Tonight', sub: 'Sun 13 Dec' },
  { iso: '2026-12-14', label: 'Mon', sub: '14 Dec' },
  { iso: '2026-12-15', label: 'Tue', sub: '15 Dec' },
]

export const PICKUP_SLOTS = ['21:00–22:00', '22:00–23:00']

/* ---------- Menu presentation (buyer app) ---------- */

export const MENU_CATEGORIES = [
  { id: 'all', label: 'All', icon: 'all' },
  { id: 'rice', label: 'Rice bowls', icon: 'rice' },
  { id: 'bento', label: 'Bento', icon: 'bento' },
  { id: 'light', label: 'Onigiri & soup', icon: 'light' },
  { id: 'bakery', label: 'Bakery', icon: 'bakery' },
] as const

export type MenuCategory = (typeof MENU_CATEGORIES)[number]['id']

export const DISH_INFO: Record<string, { category: MenuCategory; icon: string; bg: string; blurb: string }> = {
  curry: { category: 'rice', icon: 'curry', bg: '#f4c76b', blurb: 'Mild chicken curry over rice. A night-shift favourite.' },
  nikujaga: { category: 'bento', icon: 'nikujaga', bg: '#e9b98f', blurb: 'Pork and potato simmered in soy, with rice.' },
  ginger: { category: 'rice', icon: 'ginger', bg: '#d9a06b', blurb: 'Ginger pork and crisp cabbage over rice.' },
  risotto: { category: 'rice', icon: 'risotto', bg: '#ef8f7a', blurb: 'Creamy tomato risotto. Vegetarian.' },
  onigiri: { category: 'light', icon: 'onigiri', bg: '#c9d9c1', blurb: 'Two salmon onigiri and a cup of miso soup.' },
  'salmon-bento': { category: 'bento', icon: 'salmon-bento', bg: '#f2b49c', blurb: 'Grilled salmon, cabbage slaw and rice.' },
  minestrone: { category: 'light', icon: 'minestrone', bg: '#f0a77e', blurb: 'Big jar of vegetable minestrone. Vegan.' },
  toast: { category: 'bakery', icon: 'toast', bg: '#f1d49a', blurb: 'Thick French toast, two slices per box.' },
  sandwich: { category: 'bakery', icon: 'sandwich', bg: '#e8d6a8', blurb: 'Chicken, tomato and greens on soft bread.' },
}

export const FULFILMENT = [
  { id: 'delivery' as const, label: 'Delivery', detail: '05:30–07:30 to your drop-off point · free over 20 meals' },
  { id: 'pickup' as const, label: 'Pick up at Hub Sakai', detail: '05:00–06:00 · bring an insulated box' },
]

export const PAYMENTS = [
  { id: 'card' as const, label: 'Company card •••• 4242', detail: 'Held now, charged at 22:00 only if we can cook it' },
  { id: 'invoice' as const, label: 'Monthly invoice', detail: 'For registered companies · billed at month end' },
]

/* ---------- Store handover (supply side) ---------- */

export const HANDOVER_METHODS = [
  { id: 'driver' as const, label: 'Driver collects from our back door', detail: 'Gig driver with a cold box · you hand over and show the code' },
  { id: 'truck' as const, label: 'On our own return truck', detail: 'Goes with tonight\'s return run · drops at Hub Sakai on the way' },
]

export const HANDOVER_SLOTS = ['21:00–21:30', '21:30–22:00', '22:00–22:30', '22:30–23:00']

export const CHILLED_GROUPS = ['chicken', 'pork', 'salmon']

export const KG_PER_CRATE = 8
