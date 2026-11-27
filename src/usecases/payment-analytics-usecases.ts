import type { Payment } from '@/entities'
import { paymentCategoryShares } from '@/entities'
import type { PaymentRepository, PaymentStatementRepository } from './ports'

export type PaymentGroupBy = 'category' | 'owner'

export interface MonthPoint {
  year: number
  month: number
}

export interface MonthlyTotal extends MonthPoint {
  total: number
}

export interface GroupTotals {
  groupId: string
  totalsByMonth: number[]
  periodTotal: number
}

export interface GroupedMonthlyTotals {
  months: MonthPoint[]
  groups: GroupTotals[]
}

/** A payment together with the part of its total that counts in the group being inspected. */
export interface GroupPaymentShare {
  payment: Payment
  amount: number
}

interface CountedPayment {
  payment: Payment
  /** The payment's category shares, already narrowed to the selected categories. */
  shares: { categoryId: string; amount: number }[]
}

function sumAmounts(shares: { amount: number }[]): number {
  return shares.reduce((sum, share) => sum + share.amount, 0)
}

function lastMonths(monthCount: number, referenceDate: Date): MonthPoint[] {
  const months: MonthPoint[] = []
  for (let offset = monthCount - 1; offset >= 0; offset--) {
    const date = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - offset, 1)
    months.push({ year: date.getFullYear(), month: date.getMonth() })
  }
  return months
}

function monthKey(year: number, month: number): string {
  return `${year}-${month}`
}

export class PaymentAnalyticsUseCases {
  constructor(
    private paymentRepo: PaymentRepository,
    private statementRepo: PaymentStatementRepository,
  ) {}

  getMonthlyTotals(
    monthCount: number,
    referenceDate: Date,
    categoryIds?: readonly string[],
  ): MonthlyTotal[] {
    const months = lastMonths(monthCount, referenceDate)
    const totalsByMonth = new Map<string, number>(
      months.map(({ year, month }) => [monthKey(year, month), 0]),
    )

    for (const { payment, shares } of this.getCountedPayments(categoryIds)) {
      const key = monthKey(payment.paymentDate.getFullYear(), payment.paymentDate.getMonth())
      const current = totalsByMonth.get(key)
      if (current !== undefined) {
        totalsByMonth.set(key, current + sumAmounts(shares))
      }
    }

    return months.map(({ year, month }) => ({
      year,
      month,
      total: totalsByMonth.get(monthKey(year, month)) ?? 0,
    }))
  }

  getMonthlyTotalsByGroup(
    monthCount: number,
    groupBy: PaymentGroupBy,
    referenceDate: Date,
    categoryIds?: readonly string[],
  ): GroupedMonthlyTotals {
    const months = lastMonths(monthCount, referenceDate)
    const monthIndexByKey = new Map<string, number>(
      months.map(({ year, month }, index) => [monthKey(year, month), index]),
    )
    const totalsByGroup = new Map<string, number[]>()

    for (const { payment, shares } of this.getCountedPayments(categoryIds)) {
      const key = monthKey(payment.paymentDate.getFullYear(), payment.paymentDate.getMonth())
      const monthIndex = monthIndexByKey.get(key)
      if (monthIndex === undefined) continue

      for (const share of shares) {
        const groupId = groupBy === 'category' ? share.categoryId : payment.ownerId
        let totals = totalsByGroup.get(groupId)
        if (!totals) {
          totals = Array.from({ length: months.length }, () => 0)
          totalsByGroup.set(groupId, totals)
        }
        totals[monthIndex] = (totals[monthIndex] ?? 0) + share.amount
      }
    }

    const groups: GroupTotals[] = [...totalsByGroup.entries()]
      .map(([groupId, totalsByMonth]) => ({
        groupId,
        totalsByMonth,
        periodTotal: totalsByMonth.reduce((sum, value) => sum + value, 0),
      }))
      .sort((a, b) => b.periodTotal - a.periodTotal)

    return { months, groups }
  }

  getPaymentsForGroupInMonth(
    groupBy: PaymentGroupBy,
    groupId: string,
    month: MonthPoint,
    categoryIds?: readonly string[],
  ): GroupPaymentShare[] {
    const rows: GroupPaymentShare[] = []
    for (const { payment, shares } of this.getCountedPayments(categoryIds)) {
      if (
        payment.paymentDate.getFullYear() !== month.year ||
        payment.paymentDate.getMonth() !== month.month
      ) {
        continue
      }
      const inGroup =
        groupBy === 'category'
          ? shares.filter((share) => share.categoryId === groupId)
          : payment.ownerId === groupId
            ? shares
            : []
      if (inGroup.length > 0) {
        rows.push({ payment, amount: sumAmounts(inGroup) })
      }
    }
    return rows.sort((a, b) => a.payment.paymentDate.getTime() - b.payment.paymentDate.getTime())
  }

  /**
   * Non-skipped payments that count under at least one selected category. A
   * payment with an imported invoice is split by its items' categories, so
   * only the selected part of it is counted.
   */
  private getCountedPayments(categoryIds?: readonly string[]): CountedPayment[] {
    const allowedCategoryIds = categoryIds ? new Set(categoryIds) : null
    const counted: CountedPayment[] = []
    for (const payment of this.paymentRepo.getAll()) {
      if (payment.status === 'skipped') continue
      const shares = paymentCategoryShares(payment, this.statementRepo.getById(payment.id)).filter(
        (share) => !allowedCategoryIds || allowedCategoryIds.has(share.categoryId),
      )
      if (shares.length > 0) counted.push({ payment, shares })
    }
    return counted
  }
}
