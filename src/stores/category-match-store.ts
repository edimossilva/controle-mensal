import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { CategoryMatch, CategoryMatchInput } from '@/entities'
import { CategoryMatchUseCases } from '@/usecases'
import {
  getCategoryMatchRepository,
  getPaymentCategoryRepository,
  getPaymentStatementRepository,
} from '@/adapters/repositories/repository-provider'
import { useNotificationStore } from './notification-store'
import { usePaymentStatementStore } from './payment-statement-store'

function createUseCases() {
  return new CategoryMatchUseCases(
    getCategoryMatchRepository(),
    getPaymentCategoryRepository(),
    getPaymentStatementRepository(),
  )
}

export const useCategoryMatchStore = defineStore('category-match', () => {
  const matches = ref<CategoryMatch[]>([])
  const error = ref<string | null>(null)

  function loadAll() {
    matches.value = createUseCases().getAll()
  }

  function getById(id: string): CategoryMatch | undefined {
    return createUseCases().getById(id)
  }

  function create(input: CategoryMatchInput): boolean {
    const result = createUseCases().create(input)
    error.value = result.error ?? null
    if (result.success) {
      loadAll()
      useNotificationStore().success('Regra criada com sucesso.')
    }
    return result.success
  }

  function update(match: CategoryMatch): boolean {
    const result = createUseCases().update(match)
    error.value = result.error ?? null
    if (result.success) {
      loadAll()
      useNotificationStore().success('Regra atualizada com sucesso.')
    }
    return result.success
  }

  function remove(id: string): boolean {
    const result = createUseCases().delete(id)
    error.value = result.error ?? null
    if (result.success) {
      loadAll()
      useNotificationStore().success('Regra excluida com sucesso.')
    }
    return result.success
  }

  /** Fills in the invoices already imported; returns how many items were categorised. */
  function applyToImportedStatements(): number {
    const changed = createUseCases().applyToImportedStatements()
    usePaymentStatementStore().loadAll()
    useNotificationStore().success(
      changed > 0
        ? `${changed} lancamento(s) categorizado(s).`
        : 'Nenhum lancamento para categorizar.',
    )
    return changed
  }

  /** Runs the rules again over one payment's invoice, replacing the categories they match. */
  function reapplyToStatement(paymentId: string): boolean {
    const result = createUseCases().reapplyToStatement(paymentId)
    error.value = result.error ?? null
    if (result.success) {
      usePaymentStatementStore().loadAll()
      const changed = result.changed ?? 0
      useNotificationStore().success(
        changed > 0
          ? `Regras reaplicadas: ${changed} lancamento(s) atualizado(s).`
          : 'Regras reaplicadas: nenhum lancamento mudou.',
      )
    } else if (result.error) {
      useNotificationStore().error(result.error)
    }
    return result.success
  }

  return {
    matches,
    error,
    loadAll,
    getById,
    create,
    update,
    remove,
    applyToImportedStatements,
    reapplyToStatement,
  }
})
