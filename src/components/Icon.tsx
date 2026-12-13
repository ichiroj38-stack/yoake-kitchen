import {
  Bean, Beef, Carrot, Cherry, Citrus, ClipboardList, CookingPot, Croissant, Drumstick, Fish, House, LayoutGrid, LeafyGreen,
  Moon, Package, Plus, Receipt, Salad, Sandwich, Scale, ShoppingCart, Soup, Store, Sunrise, Triangle, Truck, Utensils,
  type LucideIcon,
} from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  potato: Bean, onion: Citrus, carrot: Carrot, cabbage: LeafyGreen, leafy: Salad, tomato: Cherry, chicken: Drumstick,
  pork: Beef, salmon: Fish, bread: Croissant, all: Utensils, rice: CookingPot, bento: LayoutGrid, light: Soup,
  bakery: Sandwich, curry: CookingPot, nikujaga: Soup, ginger: Beef, risotto: Cherry, onigiri: Triangle,
  'salmon-bento': Fish, minestrone: Soup, toast: Croissant, sandwich: Sandwich, home: House, cart: ShoppingCart,
  receipt: Receipt, plan: ClipboardList, store: Store, scale: Scale, truck: Truck, plus: Plus, package: Package,
  moon: Moon, sunrise: Sunrise,
}

/** Line icon by name. Unknown names render the text itself. */
export function Icon({ name, size = 24, className }: { name?: string; size?: number; className?: string }) {
  const Glyph = name ? ICONS[name] : undefined
  if (!Glyph) return <span className={className}>{name}</span>
  return <Glyph size={size} strokeWidth={1.75} className={className} aria-hidden />
}
