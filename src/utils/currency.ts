/** Whitespace and currency symbols a pasted amount may carry. */
const NOISE = /[\s ]|R\$/gi

/**
 * A well-formed amount: digits with optional ',' / '.' separators. A trailing
 * separator is allowed so half-typed input ('1,') still parses, and a leading
 * one so ',5' works. Anything else is rejected rather than stripped down --
 * deleting stray characters would silently turn '1e5' into 15.
 */
const AMOUNT_SHAPE = /^-?(?:\d+(?:[.,]\d+)*[.,]?|[.,]\d+)$/

/**
 * Formats an amount for display inside an input, in pt-BR notation and always
 * with two decimals: 1234.5 -> '1.234,50'. No currency symbol.
 */
export function formatAmount(value: number): string {
  if (!Number.isFinite(value)) return ''
  const safe = value === 0 ? 0 : value // -0 would render as '-0,00'
  return safe.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/**
 * Parses an amount typed by hand, accepting both ',' and '.' as the decimal
 * separator and tolerating thousands separators. Returns null when the input
 * does not describe a number.
 *
 * A lone '.' followed by exactly three digits is read as a thousands separator
 * ('1.500' -> 1500); any other single-dot case is a decimal separator
 * ('10.50' -> 10.5).
 */
export function parseCurrency(input: string): number | null {
  const cleaned = input.replace(NOISE, '')
  if (!AMOUNT_SHAPE.test(cleaned)) return null

  const negative = cleaned.startsWith('-')
  const body = negative ? cleaned.slice(1) : cleaned
  const commas = (body.match(/,/g) ?? []).length
  const dots = (body.match(/\./g) ?? []).length

  let normalized: string
  if (commas && dots) {
    // Both present: the rightmost separator is the decimal mark.
    const mark = body.lastIndexOf(',') > body.lastIndexOf('.') ? ',' : '.'
    const thousands = mark === ',' ? '.' : ','
    normalized = body.split(thousands).join('').replace(mark, '.')
  } else if (commas > 1 || dots > 1) {
    normalized = body.replace(/[.,]/g, '') // a repeated separator is a thousands separator
  } else if (commas === 1) {
    normalized = body.replace(',', '.')
  } else if (dots === 1) {
    normalized = /\.\d{3}$/.test(body) ? body.replace('.', '') : body
  } else {
    normalized = body
  }

  const n = Number(normalized)
  if (!Number.isFinite(n)) return null

  const rounded = Math.round(n * 100) / 100
  if (rounded === 0) return 0 // never hand back -0, which formats as '-0,00'
  return negative ? -rounded : rounded
}

/** Formats an amount as Brazilian currency: 1234.5 -> 'R$ 1.234,50'. */
export function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/**
 * Formats a difference with an explicit sign: 12.15 -> '+R$ 12,15'. Zero keeps
 * the plain form so a row with no change does not read as a gain.
 */
export function formatSignedCurrency(value: number): string {
  if (value === 0) return formatCurrency(0)
  return `${value > 0 ? '+' : '-'}${formatCurrency(Math.abs(value))}`
}
