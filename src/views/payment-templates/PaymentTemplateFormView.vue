<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { usePaymentTemplateStore } from '@/stores/payment-template-store'
import { useOwnerStore } from '@/stores/owner-store'
import { usePaymentCategoryStore } from '@/stores/payment-category-store'
import { useEntityForm } from '@/composables/use-entity-form'
import CurrencyInput from '@/components/CurrencyInput.vue'
import { lineTotal } from '@/entities'
import { formatCurrency } from '@/utils/currency'

const store = usePaymentTemplateStore()
const ownerStore = useOwnerStore()
const categoryStore = usePaymentCategoryStore()
const router = useRouter()
const { isEditMode, existing } = useEntityForm((id) => store.getById(id))

const name = ref('')
const description = ref('')
const dueDateDay = ref<number | undefined>()
const availableDateDay = ref<number | undefined>()
const value = ref(0)
const quantity = ref(1)
const website = ref('')
const websiteUsername = ref('')
const websitePassword = ref('')
const active = ref(true)
const ownerId = ref('')
const categoryId = ref('')

onMounted(() => {
  ownerStore.loadAll()
  categoryStore.loadAll()
})

watch(existing, (entity) => {
  if (entity) {
    name.value = entity.name
    description.value = entity.description ?? ''
    dueDateDay.value = entity.dueDateDay
    availableDateDay.value = entity.availableDateDay
    value.value = entity.value
    quantity.value = entity.quantity
    website.value = entity.website ?? ''
    websiteUsername.value = entity.websiteUsername ?? ''
    websitePassword.value = entity.websitePassword ?? ''
    active.value = entity.active
    ownerId.value = entity.ownerId
    categoryId.value = entity.categoryId
  }
})

function handleSubmit() {
  if (isEditMode.value && existing.value) {
    store.update({
      ...existing.value,
      name: name.value,
      description: description.value || undefined,
      dueDateDay: dueDateDay.value,
      availableDateDay: availableDateDay.value,
      value: value.value,
      quantity: quantity.value,
      website: website.value || undefined,
      websiteUsername: websiteUsername.value || undefined,
      websitePassword: websitePassword.value || undefined,
      active: active.value,
      ownerId: ownerId.value,
      categoryId: categoryId.value,
    })
  } else {
    store.create({
      name: name.value,
      description: description.value || undefined,
      dueDateDay: dueDateDay.value,
      availableDateDay: availableDateDay.value,
      value: value.value,
      quantity: quantity.value,
      website: website.value || undefined,
      websiteUsername: websiteUsername.value || undefined,
      websitePassword: websitePassword.value || undefined,
      active: active.value,
      ownerId: ownerId.value,
      categoryId: categoryId.value,
    })
  }

  if (store.error) return
  router.push('/payment-templates')
}
</script>

<template>
  <h1>{{ isEditMode ? 'Editar Modelo' : 'Novo Modelo' }}</h1>

  <p v-if="store.error" class="error">{{ store.error }}</p>

  <form @submit.prevent="handleSubmit">
    <div class="form-group">
      <label for="name">Nome</label>
      <input id="name" v-model="name" type="text" required />
    </div>
    <div class="form-group">
      <label for="description">Descricao</label>
      <input id="description" v-model="description" type="text" />
    </div>
    <div class="form-group">
      <label for="categoryId">Categoria</label>
      <select id="categoryId" v-model="categoryId" required>
        <option value="" disabled>Selecione uma categoria</option>
        <option
          v-for="category in categoryStore.categories"
          :key="category.id"
          :value="category.id"
        >
          {{ category.name }}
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
      <label for="dueDateDay">Dia de Vencimento</label>
      <input id="dueDateDay" v-model.number="dueDateDay" type="number" min="1" max="31" />
    </div>
    <div class="form-group">
      <label for="availableDateDay">Dia Disponivel para Pagamento</label>
      <input
        id="availableDateDay"
        v-model.number="availableDateDay"
        type="number"
        min="1"
        max="31"
      />
      <p class="text-sm text-text-muted mt-1">
        Dia do mes em que o pagamento fica disponivel para ser pago.
      </p>
    </div>
    <div class="form-group">
      <label for="website">Website</label>
      <input id="website" v-model="website" type="text" />
    </div>
    <div class="form-group">
      <label for="websiteUsername">Usuario do Website</label>
      <input id="websiteUsername" v-model="websiteUsername" type="text" />
    </div>
    <div class="form-group">
      <label for="websitePassword">Senha do Website</label>
      <input id="websitePassword" v-model="websitePassword" type="text" />
    </div>
    <div class="form-group">
      <label for="active" class="!mb-0 flex items-center gap-2 cursor-pointer select-none">
        <input id="active" v-model="active" type="checkbox" class="!w-auto" />
        Ativo
      </label>
      <p class="text-sm text-text-muted mt-1">Modelos inativos nao geram novos pagamentos.</p>
    </div>
    <div class="flex gap-2 mt-6">
      <button type="submit" class="btn">Salvar</button>
      <RouterLink to="/payment-templates" class="btn btn-secondary">Cancelar</RouterLink>
    </div>
  </form>
</template>
