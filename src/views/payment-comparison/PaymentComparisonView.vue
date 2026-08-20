<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { usePaymentStore } from '@/stores/payment-store'
import { usePaymentComparisonStore } from '@/stores/payment-comparison-store'
import { usePaymentTemplateStore } from '@/stores/payment-template-store'
import { useOwnerStore } from '@/stores/owner-store'
import { usePaymentCategoryStore } from '@/stores/payment-category-store'
import { useSortable } from '@/composables/use-sortable'
import { formatCurrency, formatSignedCurrency } from '@/utils/currency'
import type { PaymentComparisonRow } from '@/usecases'

const paymentStore = usePaymentStore()
const comparisonStore = usePaymentComparisonStore()
const templateStore = usePaymentTemplateStore()
const ownerStore = useOwnerStore()
const categoryStore = usePaymentCategoryStore()

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Marco',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

const now = new Date()
const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1)

// The second period is the most recent month, so the difference reads as the
// change from the first period to the second.
const monthA = ref(previous.getMonth())
const yearA = ref(previous.getFullYear())
const monthB = ref(now.getMonth())
const yearB = ref(now.getFullYear())

function swapMonths() {
  ;[monthA.value, monthB.value] = [monthB.value, monthA.value]
  ;[yearA.value, yearB.value] = [yearB.value, yearA.value]
}

// `paymentStore.payments` keeps the comparison reactive: edits elsewhere
// trigger `loadAll()`, which recomputes everything below.
const comparison = computed(() => {
  void paymentStore.payments
  return comparisonStore.compareMonths(
    { year: yearA.value, month: monthA.value },
    { year: yearB.value, month: monthB.value },
  )
})

const labelA = computed(() => `${MONTH_NAMES[monthA.value]} ${yearA.value}`)
const labelB = computed(() => `${MONTH_NAMES[monthB.value]} ${yearB.value}`)

function templateName(templateId?: string): string {
  if (!templateId) return '—'
  return templateStore.getById(templateId)?.name ?? 'Desconhecido'
}

function ownerName(ownerId: string): string {
  return ownerStore.getById(ownerId)?.name ?? 'Desconhecido'
}

function categoryName(categoryId: string): string {
  return categoryStore.getById(categoryId)?.name ?? 'Sem categoria'
}

function categoryColor(categoryId: string): string {
  return categoryStore.getById(categoryId)?.color ?? '#888'
}

/** A zero delta reads as noise, so it renders as a dash instead of 'R$ 0,00'. */
function differenceLabel(value: number): string {
  return value === 0 ? '—' : formatSignedCurrency(value)
}

/** Same precedence as the match key: modelo, then name, then category/titular. */
function rowLabel(row: PaymentComparisonRow): string {
  if (row.templateId) return templateName(row.templateId)
  if (row.name?.trim()) return row.name.trim()
  return `${categoryName(row.categoryId)} — ${ownerName(row.ownerId)}`
}

const rows = computed(() => comparison.value.rows)

const { sortedItems, sortBy, sortClass } = useSortable(
  rows,
  {
    payment: (row) => rowLabel(row).toLowerCase(),
    category: (row) => categoryName(row.categoryId).toLowerCase(),
    owner: (row) => ownerName(row.ownerId).toLowerCase(),
    valueA: (row) => row.a?.total ?? 0,
    valueB: (row) => row.b?.total ?? 0,
    difference: (row) => Math.abs(row.difference),
  },
  { key: 'difference', asc: false },
)

onMounted(() => {
  paymentStore.loadAll()
  templateStore.loadAll()
  ownerStore.loadAll()
  categoryStore.loadAll()
})
</script>

<template>
  <h1>Comparar Meses</h1>

  <div class="flex gap-x-5 gap-y-3 items-end flex-wrap mb-5">
    <div class="flex items-center gap-1.5">
      <span class="text-[0.8125rem] font-medium text-text-muted">Primeiro periodo</span>
      <select
        id="monthA"
        v-model.number="monthA"
        aria-label="Mes do primeiro periodo"
        class="!w-auto !py-1 !pl-2 !pr-7 text-[0.8125rem]"
      >
        <option v-for="(name, index) in MONTH_NAMES" :key="index" :value="index">
          {{ name }}
        </option>
      </select>
      <select
        id="yearA"
        v-model.number="yearA"
        aria-label="Ano do primeiro periodo"
        class="!w-auto !py-1 !pl-2 !pr-7 text-[0.8125rem]"
      >
        <option v-for="y in 6" :key="y" :value="now.getFullYear() - 3 + y">
          {{ now.getFullYear() - 3 + y }}
        </option>
      </select>
    </div>

    <button
      type="button"
      class="btn btn-secondary !py-1 !px-2.5 text-[0.8125rem]"
      @click="swapMonths"
    >
      Inverter
    </button>

    <div class="flex items-center gap-1.5">
      <span class="text-[0.8125rem] font-medium text-text-muted">Segundo periodo</span>
      <select
        id="monthB"
        v-model.number="monthB"
        aria-label="Mes do segundo periodo"
        class="!w-auto !py-1 !pl-2 !pr-7 text-[0.8125rem]"
      >
        <option v-for="(name, index) in MONTH_NAMES" :key="index" :value="index">
          {{ name }}
        </option>
      </select>
      <select
        id="yearB"
        v-model.number="yearB"
        aria-label="Ano do segundo periodo"
        class="!w-auto !py-1 !pl-2 !pr-7 text-[0.8125rem]"
      >
        <option v-for="y in 6" :key="y" :value="now.getFullYear() - 3 + y">
          {{ now.getFullYear() - 3 + y }}
        </option>
      </select>
    </div>
  </div>

  <section class="bg-surface border border-border rounded-lg px-5 py-4 mb-5">
    <div class="flex items-center gap-x-8 gap-y-3 flex-wrap">
      <div>
        <p class="!mb-0.5 text-[0.8125rem] text-text-muted">{{ labelA }}</p>
        <p class="!mb-0 text-[1.05rem] font-semibold">
          {{ formatCurrency(comparison.totalA) }}
        </p>
      </div>
      <div>
        <p class="!mb-0.5 text-[0.8125rem] text-text-muted">{{ labelB }}</p>
        <p class="!mb-0 text-[1.05rem] font-semibold">
          {{ formatCurrency(comparison.totalB) }}
        </p>
      </div>
      <div>
        <p class="!mb-0.5 text-[0.8125rem] text-text-muted">Diferenca</p>
        <p
          class="!mb-0 text-[1.05rem] font-semibold"
          :class="{
            'diff-down': comparison.difference < 0,
            'diff-up': comparison.difference > 0,
          }"
        >
          {{ differenceLabel(comparison.difference) }}
        </p>
      </div>
      <div class="ml-auto text-[0.8125rem] text-text-secondary">
        <p class="!mb-0.5">
          <strong>{{ comparison.onlyInBCount }}</strong> ausente(s) em {{ labelA }}
        </p>
        <p class="!mb-0">
          <strong>{{ comparison.onlyInACount }}</strong> ausente(s) em {{ labelB }}
        </p>
      </div>
    </div>
  </section>

  <section v-if="rows.length" class="bg-surface border border-border rounded-lg overflow-hidden">
    <div class="overflow-x-auto">
      <table class="!mt-0 !border-0 !rounded-none">
        <thead>
          <tr>
            <th :class="sortClass('payment')" @click="sortBy('payment')">Pagamento</th>
            <th :class="sortClass('category')" @click="sortBy('category')">Categoria</th>
            <th :class="sortClass('owner')" @click="sortBy('owner')">Titular</th>
            <th :class="sortClass('valueA')" @click="sortBy('valueA')">{{ labelA }}</th>
            <th :class="sortClass('valueB')" @click="sortBy('valueB')">{{ labelB }}</th>
            <th :class="sortClass('difference')" @click="sortBy('difference')">Diferenca</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in sortedItems"
            :key="row.key"
            :class="{ missing: row.presence !== 'both' }"
          >
            <td>{{ rowLabel(row) }}</td>
            <td>
              <span
                class="inline-block px-2 py-0.5 rounded-full text-xs font-semibold text-white"
                :style="{ backgroundColor: categoryColor(row.categoryId) }"
              >
                {{ categoryName(row.categoryId) }}
              </span>
            </td>
            <td>{{ ownerName(row.ownerId) }}</td>
            <td>
              <template v-if="row.a">
                {{ formatCurrency(row.a.total) }}
                <span v-if="row.a.payments.length > 1" class="count-pill">
                  {{ row.a.payments.length }}
                </span>
              </template>
              <span v-else class="absent-pill">Ausente</span>
            </td>
            <td>
              <template v-if="row.b">
                {{ formatCurrency(row.b.total) }}
                <span v-if="row.b.payments.length > 1" class="count-pill">
                  {{ row.b.payments.length }}
                </span>
              </template>
              <span v-else class="absent-pill">Ausente</span>
            </td>
            <td
              class="font-semibold"
              :class="{ 'diff-down': row.difference < 0, 'diff-up': row.difference > 0 }"
            >
              {{ differenceLabel(row.difference) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
  <p v-else>Nenhum pagamento nos meses selecionados.</p>
</template>

<style scoped>
@reference "../../assets/main.css";

.count-pill {
  @apply ml-1 text-xs font-semibold text-text-muted bg-black/[0.04] px-2 py-0.5 rounded-full;
}

/* Spending up is red, spending down is blue -- not the app-wide green/red. */
.diff-up {
  @apply text-danger;
}

.diff-down {
  @apply text-primary;
}

.absent-pill {
  @apply inline-block text-xs font-semibold text-text-muted bg-black/[0.04] px-2 py-0.5 rounded-full;
}

tr.missing td:first-child {
  @apply border-l-2 border-l-warning;
}
</style>
