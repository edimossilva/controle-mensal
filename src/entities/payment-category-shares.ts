import { lineTotal } from './line-total'
import type { Payment } from './payment'
import { itemCategoryId, type PaymentStatement } from './payment-statement'

/** The part of a payment's total that counts under one category. */
export interface CategoryShare {
  categoryId: string
  amount: number
}

function toCents(value: number): number {
  return Math.round(value * 100)
}

/**
 * Splits a payment's total across categories. A payment without an imported
 * invoice counts entirely under its own category; with one, each invoice item
 * counts under the item's category. Whatever the items don't account for (the
 * payment's value may differ from the invoice) stays with the payment's own
 * category, so the shares always add up to the payment's total.
 */
export function paymentCategoryShares(
  payment: Payment,
  statement?: PaymentStatement,
): CategoryShare[] {
  const totalCents = toCents(lineTotal(payment))
  if (!statement || statement.items.length === 0) {
    return [{ categoryId: payment.categoryId, amount: totalCents / 100 }]
  }

  const centsByCategory = new Map<string, number>()
  let itemsCents = 0
  for (const item of statement.items) {
    const categoryId = itemCategoryId(item, payment)
    const cents = toCents(item.value)
    centsByCategory.set(categoryId, (centsByCategory.get(categoryId) ?? 0) + cents)
    itemsCents += cents
  }
  const remainder = totalCents - itemsCents
  if (remainder !== 0) {
    centsByCategory.set(
      payment.categoryId,
      (centsByCategory.get(payment.categoryId) ?? 0) + remainder,
    )
  }

  return [...centsByCategory.entries()]
    .filter(([, cents]) => cents !== 0)
    .map(([categoryId, cents]) => ({ categoryId, amount: cents / 100 }))
}
