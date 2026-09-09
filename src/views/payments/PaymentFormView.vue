<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { usePaymentStore } from '@/stores/payment-store'
import { usePaymentTemplateStore } from '@/stores/payment-template-store'
import { useOwnerStore } from '@/stores/owner-store'
import { usePaymentCategoryStore } from '@/stores/payment-category-store'
import { useEntityForm } from '@/composables/use-entity-form'
import CurrencyInput from '@/components/CurrencyInput.vue'
import type { PaymentStatus } from '@/entities'
import { lineTotal, selectablePaymentTemplates } from '@/entities'
import { formatCurrency } from '@/utils/currency'

const store = usePaymentStore()
const templateStore = usePaymentTemplateStore()
const ownerStore = useOwnerStore()
const categoryStore = usePaymentCategoryStore()
const router = useRouter()
const { isEditMode, existing } = useEntityForm((id) => store.getById(id))

const templateId = ref('')
const name = ref('')
const paymentDate = ref(new Date().toISOString().slice(0, 10))
const dueDateDay = ref<number | undefined>()
const availableDate = ref('')
const value = ref(0)
const quantity = ref(1)
const status = ref<PaymentStatus>('pending')
const ownerId = ref('')
const categoryId = ref('')
const notes = ref('')

const templateOptions = computed(() =>
  selectablePaymentTemplates(templateStore.templates, templateId.value),
)

onMounted(() => {
  templateStore.loadAll()
  ownerStore.loadAll()
  categoryStore.loadAll()
})

/**
 * Projects a template's day-of-month onto the month already chosen for this
 * payment, clamped to that month's length, and returns it as a date input value.
 */
function dayInPaymentMonth(dayOfMonth: number): string {
  const base = new Date(paymentDate.value + 'T12:00:00')
  const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()
  const day = Math.min(dayOfMonth, lastDay)
  return new Date(base.getFullYear(), base.getMonth(), day, 12).toISOString().slice(0, 10)
}

watch(templateId, (id) => {
  if (isEditMode.value || !id) return
  const template = templateStore.getById(id)
  if (!template) return
  value.value = template.value
  quantity.value = template.quantity
  dueDateDay.value = template.dueDateDay
  availableDate.value = template.availableDateDay
    ? dayInPaymentMonth(template.availableDateDay)
    : ''
  ownerId.value = template.ownerId
  categoryId.value = template.categoryId
})

watch(existing, (entity) => {
  if (entity) {
    templateId.value = entity.templateId ?? ''
    name.value = entity.name ?? ''
    paymentDate.value = entity.paymentDate.toISOString().slice(0, 10)
    dueDateDay.value = entity.dueDateDay
    availableDate.value = entity.availableDate?.toISOString().slice(0, 10) ?? ''
    value.value = entity.value
    quantity.value = entity.quantity
    status.value = entity.status
    ownerId.value = entity.ownerId
    categoryId.value = entity.categoryId
    notes.value = entity.notes ?? ''
  }
})

function handleSubmit() {
  const parsedDate = new Date(paymentDate.value + 'T00:00:00')

  if (isEditMode.value && existing.value) {
    store.update({
      ...existing.value,
      templateId: templateId.value || undefined,
      name: name.value || undefined,
      paymentDate: parsedDate,
      dueDateDay: dueDateDay.value,
      availableDate: availableDate.value ? new Date(availableDate.value + 'T00:00:00') : undefined,
      value: value.value,
      quantity: quantity.value,
      status: status.value,
      ownerId: ownerId.value,
      categoryId: categoryId.value,
      notes: notes.value || undefined,
    })
  } else {
    store.create({
      templateId: templateId.value || undefined,
      name: name.value || undefined,
      paymentDate: parsedDate,
      dueDateDay: dueDateDay.value,
      availableDate: availableDate.value ? new Date(availableDate.value + 'T00:00:00') : undefined,
      value: value.value,
      quantity: quantity.value,
      status: status.value,
      ownerId: ownerId.value,
      categoryId: categoryId.value,
      notes: notes.value || undefined,
    })
  }

  if (store.error) return
  router.push('/payments')
}
</script>

<template>
  <h1>{{ isEditMode ? 'Editar Pagamento' : 'Novo Pagamento' }}</h1>

  <p v-if="store.error" class="error">{{ store.error }}</p>

  <form @submit.prevent="handleSubmit">
    <div class="form-group">
      <label for="templateId">Modelo</label>
      <select id="templateId" v-model="templateId">
        <option value="">Nenhum</option>
        <option v-for="t in templateOptions" :key="t.id" :value="t.id">
          {{ t.active ? t.name : `${t.name} (inativo)` }}
        </option>
      </select>
    </div>
    <div class="form-group">
      <label for="name">Nome</label>
      <input id="name" v-model="name" type="text" />
    </div>
    <div class="form-group">
      <label for="categoryId">Categoria</label>
      <select id="categoryId" v-model="categoryId" required>
        <option value="" disabled>Selecione uma categoria</option>
        <option v-for="cat in categoryStore.categories" :key="cat.id" :value="cat.id">
          {{ cat.name }}
        </option>
      </select>
    </div>
    <div class="form-group">
      <label for="ownerId">Titular</label>
      <select id="ownerId" v-model="ownerId" required>
        <option value="" disabled>Selecione um titular</option>
        <option v-for="owner in ownerStore.owners" :key="owner.id" :value="owner.id">
          {{ owner.name }}
        </option>
      </select>
    </div>
    <div class="form-group">
      <label for="value">Valor</label>
      <CurrencyInput id="value" v-model="value" required />
    </div>
    <div class="form-group">
      <label for="quantity">Quantidade</label>
      <input id="quantity" v-model.number="quantity" type="number" min="1" step="1" required />
      <p class="text-sm text-text-muted mt-1">
        Total: {{ formatCurrency(lineTotal({ value, quantity })) }}
      </p>
    </div>
    <div class="form-group">
      <label for="paymentDate">Data de Pagamento</label>
      <input id="paymentDate" v-model="paymentDate" type="date" required />
    </div>
    <div class="form-group">
      <label for="availableDate">Data Disponivel para Pagamento</label>
      <input id="availableDate" v-model="availableDate" type="date" />
    </div>
    <div class="form-group">
      <label for="dueDateDay">Dia de Vencimento</label>
      <input id="dueDateDay" v-model.number="dueDateDay" type="number" min="1" max="31" />
    </div>
    <div class="form-group">
      <label for="status">Status</label>
      <select id="status" v-model="status" required>
        <option value="pending">Pendente</option>
        <option value="paid">Pago</option>
        <option value="skipped">Ignorado</option>
      </select>
    </div>
    <div class="form-group">
      <label for="notes">Observacoes</label>
      <input id="notes" v-model="notes" type="text" />
    </div>
    <div class="flex gap-2 mt-6">
      <button type="submit" class="btn">Salvar</button>
      <RouterLink to="/payments" class="btn btn-secondary">Cancelar</RouterLink>
    </div>
  </form>
</template>
