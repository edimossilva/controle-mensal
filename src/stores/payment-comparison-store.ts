import { defineStore } from 'pinia'
import { PaymentComparisonUseCases } from '@/usecases'
import type { MonthPoint, PaymentComparison } from '@/usecases'
import { getPaymentRepository } from '@/adapters/repositories/repository-provider'

function createUseCases() {
  return new PaymentComparisonUseCases(getPaymentRepository())
}

export const usePaymentComparisonStore = defineStore('payment-comparison', () => {
  function compareMonths(monthA: MonthPoint, monthB: MonthPoint): PaymentComparison {
    return createUseCases().compareMonths(monthA, monthB)
  }

  return { compareMonths }
})
