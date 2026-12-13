export function formatYen(n: number) {
  return `¥${Math.round(n).toLocaleString('en-US')}`
}

export function formatKg(n: number) {
  const rounded = Math.round(n * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

export function formatDate(iso: string) {
  const [year, month, day] = iso.split('-').map(Number)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${day} ${months[(month ?? 1) - 1]} ${year}`
}

export function pct(ratio: number) {
  return `${Math.round(ratio * 100)}%`
}

export function formatGrams(grams: number) {
  if (grams >= 1000) {
    const kg = grams / 1000
    const text = kg.toFixed(2).replace(/0$/, '').replace(/\.0$/, '')
    return `${text} kg`
  }
  return `${grams} g`
}
