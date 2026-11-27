export interface PaymentCategory {
  id: string
  name: string
  description?: string
  color: string
  createdAt: Date
  updatedAt: Date
}

export function createPaymentCategory(
  name: string,
  color: string,
  description?: string,
): PaymentCategory {
  const now = new Date()
  return {
    id: crypto.randomUUID(),
    name,
    description,
    color,
    createdAt: now,
    updatedAt: now,
  }
}

/** Distinct colours, all dark enough to carry the white text of a category badge. */
const CATEGORY_PALETTE = [
  '#1a9dc0',
  '#16a76a',
  '#d4555a',
  '#7c6ee6',
  '#c98a4b',
  '#e0719b',
  '#5b8def',
  '#8a9a2f',
  '#c2410c',
  '#0f766e',
  '#a855f7',
  '#be123c',
  '#4d7c0f',
  '#1d4ed8',
  '#b45309',
  '#0e7490',
  '#9d174d',
  '#57534e',
  '#6d28d9',
  '#15803d',
]

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const a = saturation * Math.min(lightness, 1 - lightness)
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12
    const value = lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/**
 * A colour none of the given ones use: the first free palette entry, or, once
 * the palette runs out, hues spread around the colour wheel.
 */
export function unusedCategoryColor(usedColors: string[]): string {
  const used = new Set(usedColors.map((color) => color.toLowerCase()))
  const free = CATEGORY_PALETTE.find((color) => !used.has(color))
  if (free) return free
  for (let step = 0; ; step++) {
    const color = hslToHex((step * 137.508) % 360, 0.55, 0.42)
    if (!used.has(color)) return color
  }
}
