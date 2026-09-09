<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { usePaymentStore } from '@/stores/payment-store'
import { usePaymentComparisonStore } from '@/stores/payment-comparison-store'
import { usePaymentTemplateStore } from '@/stores/payment-template-store'
import { useOwnerStore } from '@/stores/owner-store'
import { usePaymentCategoryStore } from '@/stores/payment-category-store'
import { useSortable } from '@/composables/use-sortable'
import CurrencyInput from '@/components/CurrencyInput.vue'
import ComparisonAmountCell from '@/components/ComparisonAmountCell.vue'
import { lineTotal, selectablePaymentTemplates } from '@/entities'
import type { Payment, PaymentStatus } from '@/entities'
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

// ── Edit dialog ─────────────────────────────────────────────────
// Every payment in a row is editable in place: the comparison recomputes from
// `paymentStore.payments`, so a save refreshes the table and its totals.
const editDialog = ref<HTMLDialogElement>()
/** null while closed; 'create' fills the gap an 'Ausente' cell represents. */
const dialogMode = ref<'edit' | 'create' | null>(null)
const editing = ref<Payment | null>(null)
const copiedFromLabel = ref('')
const editError = ref<string | null>(null)

const editTemplateId = ref('')
const editName = ref('')
const editCategoryId = ref('')
const editOwnerId = ref('')
const editValue = ref(0)
const editQuantity = ref(1)
const editDate = ref('')
const editAvailableDate = ref('')
const editDueDateDay = ref<number | undefined>()
const editStatus = ref<PaymentStatus>('pending')
const editNotes = ref('')

const templateOptions = computed(() =>
  selectablePaymentTemplates(templateStore.templates, editTemplateId.value),
)

function openEdit(payment: Payment) {
  dialogMode.value = 'edit'
  editing.value = payment
  editError.value = null
  editTemplateId.value = payment.templateId ?? ''
  editName.value = payment.name ?? ''
  editCategoryId.value = payment.categoryId
  editOwnerId.value = payment.ownerId
  editValue.value = payment.value
  editQuantity.value = payment.quantity
  editDate.value = payment.paymentDate.toISOString().slice(0, 10)
  editAvailableDate.value = payment.availableDate?.toISOString().slice(0, 10) ?? ''
  editDueDateDay.value = payment.dueDateDay
  editStatus.value = payment.status
  editNotes.value = payment.notes ?? ''
  editDialog.value?.showModal()
}

/**
 * Keeps the source's day of month, clamped to the target month's length so
 * copying a 31st into a shorter month lands on its last day.
 */
function dateInMonth(year: number, month: number, source: Payment): string {
  return dayInMonth(year, month, source.dueDateDay ?? source.paymentDate.getDate())
}

/** The same clamping, for a day that is already known. */
function dayInMonth(year: number, month: number, day: number): string {
  const lastDay = new Date(year, month + 1, 0).getDate()
  return new Date(year, month, Math.min(day, lastDay)).toISOString().slice(0, 10)
}

/**
 * Fills an absent month from the payment on the same row: the values are
 * copied, but the record is new -- it gets its own id, and its status starts
 * as pending rather than inheriting a 'paid' that never happened.
 */
function openCreate(row: PaymentComparisonRow, target: 'a' | 'b') {
  const source = (target === 'a' ? row.b : row.a)?.payments[0]
  if (!source) return

  const year = target === 'a' ? yearA.value : yearB.value
  const month = target === 'a' ? monthA.value : monthB.value

  dialogMode.value = 'create'
  editing.value = null
  copiedFromLabel.value = target === 'a' ? labelB.value : labelA.value
  editError.value = null
  editTemplateId.value = source.templateId ?? ''
  editName.value = source.name ?? ''
  editCategoryId.value = source.categoryId
  editOwnerId.value = source.ownerId
  editValue.value = source.value
  editQuantity.value = source.quantity
  editDate.value = dateInMonth(year, month, source)
  editAvailableDate.value = source.availableDate
    ? dayInMonth(year, month, source.availableDate.getDate())
    : ''
  editDueDateDay.value = source.dueDateDay
  editStatus.value = 'pending'
  editNotes.value = source.notes ?? ''
  editDialog.value?.showModal()
}

function closeEdit() {
  editDialog.value?.close()
}

/** Esc and the backdrop close natively, so the reset lives on the close event. */
function handleDialogClose() {
  dialogMode.value = null
  editing.value = null
  copiedFromLabel.value = ''
  editError.value = null
}

function saveEdit() {
  const fields = {
    templateId: editTemplateId.value || undefined,
    name: editName.value || undefined,
    categoryId: editCategoryId.value,
    ownerId: editOwnerId.value,
    value: editValue.value,
    quantity: editQuantity.value,
    paymentDate: new Date(editDate.value + 'T00:00:00'),
    availableDate: editAvailableDate.value
      ? new Date(editAvailableDate.value + 'T00:00:00')
      : undefined,
    dueDateDay: editDueDateDay.value,
    status: editStatus.value,
    notes: editNotes.value || undefined,
  }

  let saved = false
  if (dialogMode.value === 'edit' && editing.value) {
    saved = paymentStore.update({ ...editing.value, ...fields })
  } else if (dialogMode.value === 'create') {
    saved = paymentStore.create(fields)
  }

  if (saved) {
    closeEdit()
    return
  }
  editError.value = paymentStore.error
}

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
              <ComparisonAmountCell :side="row.a" @edit="openEdit" @create="openCreate(row, 'a')" />
            </td>
            <td>
              <ComparisonAmountCell :side="row.b" @edit="openEdit" @create="openCreate(row, 'b')" />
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

  <dialog ref="editDialog" class="!m-auto w-[min(420px,92vw)]" @close="handleDialogClose">
    <form v-if="dialogMode" @submit.prevent="saveEdit">
      <div class="mb-4">
        <h2 class="text-[1.05rem] !mb-0 !tracking-normal">
          {{ dialogMode === 'create' ? 'Novo Pagamento' : 'Editar Pagamento' }}
        </h2>
        <p v-if="dialogMode === 'create'" class="!mb-0 mt-1 text-[0.8125rem] text-text-muted">
          Valores copiados de {{ copiedFromLabel }}.
        </p>
      </div>

      <p v-if="editError" class="error !mt-0 mb-4">{{ editError }}</p>

      <div class="form-group">
        <label for="editTemplateId">Modelo</label>
        <select id="editTemplateId" v-model="editTemplateId">
          <option value="">Nenhum</option>
          <option v-for="t in templateOptions" :key="t.id" :value="t.id">
            {{ t.active ? t.name : `${t.name} (inativo)` }}
          </option>
        </select>
      </div>
      <div class="form-group">
        <label for="editName">Nome</label>
        <input id="editName" v-model="editName" type="text" />
      </div>
      <div class="form-group">
        <label for="editCategoryId">Categoria</label>
        <select id="editCategoryId" v-model="editCategoryId" required>
          <option value="" disabled>Selecione uma categoria</option>
          <option v-for="cat in categoryStore.categories" :key="cat.id" :value="cat.id">
            {{ cat.name }}
          </option>
        </select>
      </div>
      <div class="form-group">
        <label for="editOwnerId">Titular</label>
        <select id="editOwnerId" v-model="editOwnerId" required>
          <option value="" disabled>Selecione um titular</option>
          <option v-for="owner in ownerStore.owners" :key="owner.id" :value="owner.id">
            {{ owner.name }}
          </option>
        </select>
      </div>
      <div class="form-group">
        <label for="editValue">Valor</label>
        <CurrencyInput id="editValue" v-model="editValue" required />
      </div>
      <div class="form-group">
        <label for="editQuantity">Quantidade</label>
        <input
          id="editQuantity"
          v-model.number="editQuantity"
          type="number"
          min="1"
          step="1"
          required
        />
        <p class="text-sm text-text-muted mt-1">
          Total: {{ formatCurrency(lineTotal({ value: editValue, quantity: editQuantity })) }}
        </p>
      </div>
      <div class="form-group">
        <label for="editAvailableDate">Data Disponivel para Pagamento</label>
        <input id="editAvailableDate" v-model="editAvailableDate" type="date" />
      </div>
      <div class="form-group">
        <label for="editDate">Data de Pagamento</label>
        <input id="editDate" v-model="editDate" type="date" required />
      </div>
      <div class="form-group">
        <label for="editDueDateDay">Dia de Vencimento</label>
        <input id="editDueDateDay" v-model.number="editDueDateDay" type="number" min="1" max="31" />
      </div>
      <div class="form-group">
        <label for="editStatus">Status</label>
        <select id="editStatus" v-model="editStatus" required>
          <option value="pending">Pendente</option>
          <option value="paid">Pago</option>
          <option value="skipped">Ignorado</option>
        </select>
      </div>
      <div class="form-group !mb-0">
        <label for="editNotes">Observacoes</label>
        <input id="editNotes" v-model="editNotes" type="text" />
      </div>

      <div class="dialog-actions">
        <button type="button" class="btn btn-secondary" @click="closeEdit">Cancelar</button>
        <button type="submit" class="btn">Salvar</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
@reference "../../assets/main.css";

/* Spending up is red, spending down is blue -- not the app-wide green/red. */
.diff-up {
  @apply text-danger;
}

.diff-down {
  @apply text-primary;
}

tr.missing td:first-child {
  @apply border-l-2 border-l-warning;
}
</style>
