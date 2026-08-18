/**
 * Guards against non-numeric values reaching balance arithmetic and Firestore.
 * The UI parses amounts before they get here, but these checks keep the
 * invariant even if a view binds an input directly.
 *
 * Each helper returns a Portuguese error message, or null when the value is
 * acceptable.
 */

/** For amounts that must be strictly positive: payments, templates, transfers. */
export function validatePositiveAmount(value: number, label = 'Valor'): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return `${label} invalido.`
  }
  if (value <= 0) {
    return `${label} deve ser maior que zero.`
  }
  return null
}

/** For balances, which may legitimately be zero or negative. */
export function validateFiniteAmount(value: number, label = 'Valor'): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return `${label} invalido.`
  }
  return null
}
