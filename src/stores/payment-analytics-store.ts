import { defineStore } from 'pinia'
import { PaymentAnalyticsUseCases } from '@/usecases'
import type {
  PaymentGroupBy,
  MonthPoint,
  MonthlyTotal,
  GroupedMonthlyTotals,
  GroupPaymentShare,
} from '@/usecases'
import {
  getPaymentRepository,
  getPaymentStatementRepository,
} from '@/adapters/repositories/repository-provider'

function createUseCases() {
  return new PaymentAnalyticsUseCases(getPaymentRepository(), getPaymentStatementRepository())
}

export const usePaymentAnalyticsStore = defineStore('payment-analytics', () => {
  function getMonthlyTotals(monthCount: number, categoryIds?: readonly string[]): MonthlyTotal[] {
    return createUseCases().getMonthlyTotals(monthCount, new Date(), categoryIds)
  }

  function getMonthlyTotalsByGroup(
    monthCount: number,
    groupBy: PaymentGroupBy,
    categoryIds?: readonly string[],
    referenceDate: Date = new Date(),
  ): GroupedMonthlyTotals {
    return createUseCases().getMonthlyTotalsByGroup(monthCount, groupBy, referenceDate, categoryIds)
  }

  function getPaymentsForGroupInMonth(
    groupBy: PaymentGroupBy,
    groupId: string,
    month: MonthPoint,
    categoryIds?: readonly string[],
  ): GroupPaymentShare[] {
    return createUseCases().getPaymentsForGroupInMonth(groupBy, groupId, month, categoryIds)
  }

  return { getMonthlyTotals, getMonthlyTotalsByGroup, getPaymentsForGroupInMonth }
})
