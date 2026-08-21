import type { Payment } from '@/entities'
import { lineTotal } from '@/entities'
import type { PaymentRepository } from './ports'
import type { MonthPoint } from './payment-analytics-usecases'

/** Which of the two compared months actually contains the payment. */
export type ComparisonPresence = 'both' | 'onlyA' | 'onlyB'

export interface ComparisonSide {
  /** More than one when several payments collapse into the same match key. */
  payments: Payment[]
  total: number
}

export interface PaymentComparisonRow {
  key: string
  templateId?: string
  name?: string
  categoryId: string
  ownerId: string
  a: ComparisonSide | null
  b: ComparisonSide | null
  /** Change from month A to month B: `b.total - a.total`. */
  difference: number
  presence: ComparisonPresence
}

export interface PaymentComparison {
  monthA: MonthPoint
  monthB: MonthPoint
  rows: PaymentComparisonRow[]
  totalA: number
  totalB: number
  difference: number
  onlyInACount: number
  onlyInBCount: number
}

/**
 * Identifies "the same payment" across two months. A payment generated from a
 * modelo always carries its templateId, so that is the strongest key; a manual
 * payment falls back to its name, and a nameless one to category + titular.
 * The prefixes keep the three key spaces from colliding.
 */
function matchKey(payment: Payment): string {
  if (payment.templateId) return `t:${payment.templateId}`
  const name = payment.name?.trim().toLowerCase()
  if (name) return `n:${name}`
  return `co:${payment.categoryId}:${payment.ownerId}`
}

function isInMonth(payment: Payment, { year, month }: MonthPoint): boolean {
  return payment.paymentDate.getFullYear() === year && payment.paymentDate.getMonth() === month
}

function groupByKey(payments: Payment[]): Map<string, ComparisonSide> {
  const sides = new Map<string, ComparisonSide>()
  for (const payment of payments) {
    const key = matchKey(payment)
    let side = sides.get(key)
    if (!side) {
      side = { payments: [], total: 0 }
      sides.set(key, side)
    }
    side.payments.push(payment)
    side.total += lineTotal(payment)
  }
  return sides
}

export class PaymentComparisonUseCases {
  constructor(private paymentRepo: PaymentRepository) {}

  /**
   * Pairs up the payments of two months. Every status counts as present --
   * a skipped payment still exists in its month, so it is not reported as
   * missing.
   */
  compareMonths(monthA: MonthPoint, monthB: MonthPoint): PaymentComparison {
    const all = this.paymentRepo.getAll()
    const sidesA = groupByKey(all.filter((payment) => isInMonth(payment, monthA)))
    const sidesB = groupByKey(all.filter((payment) => isInMonth(payment, monthB)))

    const rows: PaymentComparisonRow[] = []
    let totalA = 0
    let totalB = 0
    let onlyInACount = 0
    let onlyInBCount = 0

    for (const key of new Set([...sidesA.keys(), ...sidesB.keys()])) {
      const a = sidesA.get(key) ?? null
      const b = sidesB.get(key) ?? null
      const reference = a?.payments[0] ?? b?.payments[0]
      if (!reference) continue

      const difference = (b?.total ?? 0) - (a?.total ?? 0)
      totalA += a?.total ?? 0
      totalB += b?.total ?? 0

      let presence: ComparisonPresence = 'both'
      if (!b) {
        presence = 'onlyA'
        onlyInACount++
      } else if (!a) {
        presence = 'onlyB'
        onlyInBCount++
      }

      rows.push({
        key,
        templateId: reference.templateId,
        name: reference.name,
        categoryId: reference.categoryId,
        ownerId: reference.ownerId,
        a,
        b,
        difference,
        presence,
      })
    }

    // Biggest swings -- including the missing ones -- surface first.
    rows.sort((x, y) => Math.abs(y.difference) - Math.abs(x.difference))

    return {
      monthA,
      monthB,
      rows,
      totalA,
      totalB,
      difference: totalB - totalA,
      onlyInACount,
      onlyInBCount,
    }
  }
}
