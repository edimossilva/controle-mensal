import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { ParsedStatement, PaymentStatement } from '@/entities'
import { PaymentStatementUseCases } from '@/usecases'
import {
  getCategoryMatchRepository,
  getPaymentCategoryRepository,
  getPaymentRepository,
  getPaymentStatementRepository,
} from '@/adapters/repositories/repository-provider'
import { SantanderStatementParser } from '@/adapters/pdf/santander-statement-parser'
import { useNotificationStore } from './notification-store'
import { usePaymentStore } from './payment-store'

function createUseCases() {
  return new PaymentStatementUseCases(
    getPaymentStatementRepository(),
    getPaymentRepository(),
    getPaymentCategoryRepository(),
    getCategoryMatchRepository(),
  )
}

export const usePaymentStatementStore = defineStore('payment-statement', () => {
  const statements = ref<PaymentStatement[]>([])
  const parsing = ref(false)
  const error = ref<string | null>(null)

  function loadAll() {
    statements.value = createUseCases().getAll()
  }

  function getByPaymentId(paymentId: string): PaymentStatement | undefined {
    return createUseCases().getByPaymentId(paymentId)
  }

  /** Reads an invoice file without saving anything. Returns null (and notifies) on failure. */
  async function parseFile(file: File): Promise<ParsedStatement | null> {
    parsing.value = true
    error.value = null
    try {
      return await new SantanderStatementParser().parse(await file.arrayBuffer(), file.name)
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Nao foi possivel ler a fatura.'
      useNotificationStore().error(error.value)
      return null
    } finally {
      parsing.value = false
    }
  }

  function importStatement(
    paymentId: string,
    parsed: ParsedStatement,
    updatePaymentValue: boolean,
  ): boolean {
    const result = createUseCases().importStatement(paymentId, parsed, { updatePaymentValue })
    error.value = result.error ?? null
    if (result.success) {
      loadAll()
      usePaymentStore().loadAll()
      const matched = result.matched ?? 0
      useNotificationStore().success(
        matched > 0
          ? `Fatura importada: ${parsed.items.length} lancamentos, ${matched} categorizados automaticamente.`
          : `Fatura importada: ${parsed.items.length} lancamentos.`,
      )
    } else if (result.error) {
      useNotificationStore().error(result.error)
    }
    return result.success
  }

  /** `categoryId` undefined sends the items back to the payment's category. */
  function setItemsCategory(
    paymentId: string,
    itemIds: string[],
    categoryId: string | undefined,
  ): boolean {
    const result = createUseCases().setItemsCategory(paymentId, itemIds, categoryId)
    error.value = result.error ?? null
    if (result.success) {
      loadAll()
      if (itemIds.length > 1) {
        useNotificationStore().success(`Categoria aplicada a ${itemIds.length} lancamentos.`)
      }
    } else if (result.error) {
      useNotificationStore().error(result.error)
    }
    return result.success
  }

  function remove(paymentId: string): boolean {
    const result = createUseCases().remove(paymentId)
    error.value = result.error ?? null
    if (result.success) {
      loadAll()
      useNotificationStore().success('Fatura removida com sucesso.')
    }
    return result.success
  }

  return {
    statements,
    parsing,
    error,
    loadAll,
    getByPaymentId,
    parseFile,
    importStatement,
    setItemsCategory,
    remove,
  }
})
