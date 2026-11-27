<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useCategoryMatchStore } from '@/stores/category-match-store'
import { usePaymentCategoryStore } from '@/stores/payment-category-store'
import { useEntityForm } from '@/composables/use-entity-form'
import type { CategoryMatchType } from '@/entities'

const store = useCategoryMatchStore()
const categoryStore = usePaymentCategoryStore()
const router = useRouter()
const { isEditMode, existing } = useEntityForm((id) => store.getById(id))

const pattern = ref('')
const matchType = ref<CategoryMatchType>('contains')
const categoryId = ref('')

onMounted(() => {
  store.error = null
  categoryStore.loadAll()
})

watch(existing, (entity) => {
  if (entity) {
    pattern.value = entity.pattern
    matchType.value = entity.matchType
    categoryId.value = entity.categoryId
  }
})

function handleSubmit() {
  const input = { pattern: pattern.value, matchType: matchType.value, categoryId: categoryId.value }
  const saved =
    isEditMode.value && existing.value
      ? store.update({ ...existing.value, ...input })
      : store.create(input)
  if (saved) router.push('/category-matches')
}
</script>

<template>
  <h1>{{ isEditMode ? 'Editar Regra' : 'Nova Regra' }}</h1>

  <p v-if="store.error" class="error">{{ store.error }}</p>

  <form @submit.prevent="handleSubmit">
    <div class="form-group">
      <label for="pattern">Texto</label>
      <input id="pattern" v-model="pattern" type="text" placeholder="Ex.: UBER" required />
      <p class="text-sm text-text-muted mt-1">
        Comparado com a descricao do lancamento, ignorando maiusculas e espacos.
      </p>
    </div>
    <div class="form-group">
      <label for="matchType">Tipo</label>
      <select id="matchType" v-model="matchType" required>
        <option value="exact">Nome exato</option>
        <option value="contains">Nome contem</option>
      </select>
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
    <div class="flex gap-2 mt-6">
      <button type="submit" class="btn">Salvar</button>
      <RouterLink to="/category-matches" class="btn btn-secondary">Cancelar</RouterLink>
    </div>
  </form>
</template>
