<script setup lang="ts">
import { onMounted, ref, toRef } from 'vue'
import { useCategoryMatchStore } from '@/stores/category-match-store'
import { usePaymentCategoryStore } from '@/stores/payment-category-store'
import { useSortable } from '@/composables/use-sortable'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import type { CategoryMatchType } from '@/entities'

const TYPE_LABELS: Record<CategoryMatchType, string> = {
  exact: 'Nome exato',
  contains: 'Nome contem',
}

const store = useCategoryMatchStore()
const categoryStore = usePaymentCategoryStore()
const confirmDialog = ref<InstanceType<typeof ConfirmDialog>>()
const pendingDeleteId = ref<string>()

function categoryName(categoryId: string): string {
  return categoryStore.getById(categoryId)?.name ?? 'Sem categoria'
}

function categoryColor(categoryId: string): string {
  return categoryStore.getById(categoryId)?.color ?? '#888'
}

const { sortedItems, sortBy, sortClass } = useSortable(
  toRef(store, 'matches'),
  {
    pattern: (m) => m.pattern.toLowerCase(),
    type: (m) => TYPE_LABELS[m.matchType],
    category: (m) => categoryName(m.categoryId).toLowerCase(),
  },
  { key: 'pattern' },
)

onMounted(() => {
  store.loadAll()
  categoryStore.loadAll()
})

function confirmDelete(id: string) {
  pendingDeleteId.value = id
  confirmDialog.value?.open()
}

function handleDelete() {
  if (pendingDeleteId.value) {
    store.remove(pendingDeleteId.value)
  }
}
</script>

<template>
  <div class="flex items-center justify-between gap-3 flex-wrap mb-2">
    <h1 class="!mb-0">Regras de Categoria</h1>
    <div class="flex gap-2 flex-wrap">
      <button
        v-if="store.matches.length"
        type="button"
        class="btn btn-secondary"
        @click="store.applyToImportedStatements()"
      >
        Aplicar as faturas importadas
      </button>
      <RouterLink to="/category-matches/new" class="btn">Nova Regra</RouterLink>
    </div>
  </div>
  <p class="text-sm text-text-muted mb-6">
    Ao importar uma fatura, cada lancamento recebe a categoria da regra que combina com a sua
    descricao. Uma regra de nome exato vence uma de "contem"; entre as de "contem", vence o texto
    mais longo. Maiusculas e espacos sao ignorados.
  </p>

  <table v-if="store.matches.length">
    <thead>
      <tr>
        <th :class="sortClass('pattern')" @click="sortBy('pattern')">Texto</th>
        <th :class="sortClass('type')" @click="sortBy('type')">Tipo</th>
        <th :class="sortClass('category')" @click="sortBy('category')">Categoria</th>
        <th>Acoes</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="match in sortedItems" :key="match.id">
        <td>{{ match.pattern }}</td>
        <td>{{ TYPE_LABELS[match.matchType] }}</td>
        <td>
          <span
            class="inline-block px-2 py-0.5 rounded-full text-xs font-semibold text-white"
            :style="{ backgroundColor: categoryColor(match.categoryId) }"
          >
            {{ categoryName(match.categoryId) }}
          </span>
        </td>
        <td>
          <div class="actions">
            <RouterLink :to="`/category-matches/${match.id}/edit`" class="btn-link">
              Editar
            </RouterLink>
            <button type="button" class="btn-link danger" @click="confirmDelete(match.id)">
              Excluir
            </button>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
  <p v-else>
    Nenhuma regra cadastrada. Elas tambem sao criadas automaticamente quando voce escolhe a
    categoria de um lancamento de fatura.
  </p>

  <ConfirmDialog ref="confirmDialog" @confirm="handleDelete" />
</template>
