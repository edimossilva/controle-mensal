import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { PaymentCategory } from '@/entities'
import { PaymentCategoryUseCases } from '@/usecases'
import {
  getCategoryMatchRepository,
  getPaymentCategoryRepository,
  getPaymentTemplateRepository,
  getPaymentRepository,
  getPaymentStatementRepository,
} from '@/adapters/repositories/repository-provider'
import { useNotificationStore } from './notification-store'

function createUseCases() {
  return new PaymentCategoryUseCases(
    getPaymentCategoryRepository(),
    getPaymentTemplateRepository(),
    getPaymentRepository(),
    getPaymentStatementRepository(),
    getCategoryMatchRepository(),
  )
}

export const usePaymentCategoryStore = defineStore('payment-category', () => {
  const categories = ref<PaymentCategory[]>([])
  const error = ref<string | null>(null)

  /** Kept in alphabetical order, so every category select and list reads the same way. */
  function loadAll() {
    categories.value = createUseCases()
      .getAll()
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }))
  }

  function getById(id: string): PaymentCategory | undefined {
    return createUseCases().getById(id)
  }

  function create(name: string, color: string, description?: string) {
    createUseCases().create(name, color, description)
    loadAll()
    useNotificationStore().success('Categoria criada com sucesso.')
  }

  function update(category: PaymentCategory) {
    createUseCases().update(category)
    loadAll()
    useNotificationStore().success('Categoria atualizada com sucesso.')
  }

  function remove(id: string): boolean {
    const result = createUseCases().delete(id)
    error.value = result.error ?? null
    if (result.success) {
      loadAll()
      useNotificationStore().success('Categoria excluida com sucesso.')
    }
    return result.success
  }

  /** A colour no category uses yet. */
  function nextColor(): string {
    return createUseCases().nextColor()
  }

  /** Recolours categories that share a colour; returns how many changed. */
  function makeColorsUnique(): number {
    const changed = createUseCases().makeColorsUnique()
    loadAll()
    useNotificationStore().success(
      changed > 0 ? `${changed} categoria(s) com nova cor.` : 'As cores ja sao unicas.',
    )
    return changed
  }

  return {
    categories,
    error,
    loadAll,
    getById,
    create,
    update,
    remove,
    nextColor,
    makeColorsUnique,
  }
})
