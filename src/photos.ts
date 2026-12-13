/* Free photos from Unsplash (Unsplash License), served from Unsplash's image CDN. Keyed by recipe id or ingredient group. */
const IDS: Record<string, string> = {
  curry: '1705313381636-672463bfa6fa',
  nikujaga: '1745123129024-d97c4b71ed4d',
  ginger: '1679279726937-122c49626802',
  risotto: '1476124369491-e7addf5db371',
  onigiri: '1563998956996-5c863bfe0dfd',
  'salmon-bento': '1594955332421-2033cfd867b4',
  minestrone: '1611068120813-eca5a8cbf793',
  toast: '1595044643502-616eeebbdff3',
  sandwich: '1553909489-cd47e0907980',
  potato: '1590165482129-1b8b27698780',
  onion: '1757813027601-49030d3162ae',
  carrot: '1598170845058-32b9d6a5da37',
  cabbage: '1611105637889-3afd7295bdbf',
  leafy: '1574316071802-0d684efa7bf5',
  tomato: '1582284540020-8acbe03f4924',
  chicken: '1587593810167-a84920ea0781',
  pork: '1623047437095-27418540c288',
  salmon: '1499125562588-29fb8a56b5d5',
  bread: '1598373182133-52452f7691ef',
}

export function photoFor(key: string, width = 400) {
  const id = IDS[key]
  return id ? `https://images.unsplash.com/photo-${id}?w=${width}&h=${Math.round(width * 0.66)}&fit=crop&auto=format&q=70` : undefined
}
