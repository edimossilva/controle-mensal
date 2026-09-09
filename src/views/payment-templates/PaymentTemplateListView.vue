<script setup lang="ts">
import { onMounted, ref, toRef } from 'vue'
import { usePaymentTemplateStore } from '@/stores/payment-template-store'
import { useOwnerStore } from '@/stores/owner-store'
import { usePaymentCategoryStore } from '@/stores/payment-category-store'
import { useSortable } from '@/composables/use-sortable'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { lineTotal } from '@/entities'
import { formatCurrency } from '@/utils/currency'

const store = usePaymentTemplateStore()
const ownerStore = useOwnerStore()
const categoryStore = usePaymentCategoryStore()
const confirmDialog = ref<InstanceType<typeof ConfirmDialog>>()
const pendingDeleteId = ref<string>()

function ownerName(ownerId: string): string {
  return ownerStore.getById(ownerId)?.name ?? 'Desconhecido'
}

function categoryName(categoryId: string): string {
  return categoryStore.getById(categoryId)?.name ?? 'Desconhecida'
}

const { sortedItems, sortBy, sortClass } = useSortable(toRef(store, 'templates'), {
  name: (t) => t.name.toLowerCase(),
  category: (t) => categoryName(t.categoryId).toLowerCase(),
  owner: (t) => ownerName(t.ownerId).toLowerCase(),
  value: (t) => t.value,
  quantity: (t) => t.quantity,
  total: (t) => lineTotal(t),
  active: (t) => (t.active ? 0 : 1),
})

onMounted(() => {
  store.loadAll()
  ownerStore.loadAll()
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
  <div class="flex items-center justify-between mb-6">
    <h1 class="!mb-0">Modelos de Pagamento</h1>
    <RouterLink to="/payment-templates/new" class="btn">Novo Modelo</RouterLink>
  </div>

  <p v-if="store.error" class="error">{{ store.error }}</p>

  <table v-if="store.templates.length">
    <thead>
      <tr>
        <th :class="sortClass('name')" @click="sortBy('name')">Nome</th>
        <th :class="sortClass('category')" @click="sortBy('category')">Categoria</th>
        <th :class="sortClass('owner')" @click="sortBy('owner')">Titular</th>
        <th :class="sortClass('value')" @click="sortBy('value')">Valor</th>
        <th :class="sortClass('quantity')" @click="sortBy('quantity')">Qtd.</th>
        <th :class="sortClass('total')" @click="sortBy('total')">Total</th>
        <th :class="sortClass('active')" @click="sortBy('active')">Situacao</th>
        <th>Acoes</th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="template in sortedItems"
        :key="template.id"
        :class="{ 'opacity-55': !template.active }"
      >
        <td>{{ template.name }}</td>
        <td>{{ categoryName(template.categoryId) }}</td>
        <td>{{ ownerName(template.ownerId) }}</td>
        <td>{{ formatCurrency(template.value) }}</td>
        <td>{{ template.quantity }}</td>
        <td>{{ formatCurrency(lineTotal(template)) }}</td>
        <td :class="template.active ? 'positive' : 'text-text-muted'">
          {{ template.active ? 'Ativo' : 'Inativo' }}
        </td>
        <td>
          <div class="actions">
            <RouterLink :to="`/payment-templates/${template.id}/edit`" class="btn-link">
              Editar
            </RouterLink>
            <button
              type="button"
              class="btn-link"
              @click="store.setActive(template.id, !template.active)"
            >
              {{ template.active ? 'Desativar' : 'Ativar' }}
            </button>
            <button type="button" class="btn-link danger" @click="confirmDelete(template.id)">
              Excluir
            </button>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
  <p v-else>Nenhum modelo cadastrado.</p>

  <ConfirmDialog ref="confirmDialog" @confirm="handleDelete" />
</template>
