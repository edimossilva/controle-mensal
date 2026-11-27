<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { usePaymentStore } from '@/stores/payment-store'
import { usePaymentStatementStore } from '@/stores/payment-statement-store'
import { usePaymentTemplateStore } from '@/stores/payment-template-store'
import { useOwnerStore } from '@/stores/owner-store'
import { usePaymentCategoryStore } from '@/stores/payment-category-store'
import { useCategoryMatchStore } from '@/stores/category-match-store'
import { useSortable } from '@/composables/use-sortable'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import type {
  ParsedStatement,
  PaymentStatementItem,
  PaymentStatus,
  StatementItemKind,
} from '@/entities'
import { itemCategoryId, lineTotal, matchKey, statementItemsTotal } from '@/entities'
import { formatCurrency } from '@/utils/currency'

interface CardGroup {
  key: string
  holder: string
  last4: string
  items: PaymentStatementItem[]
  total: number
}

const STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pendente',
  paid: 'Pago',
  skipped: 'Ignorado',
}

const KIND_LABELS: Record<StatementItemKind, string> = {
  expense: 'Compra',
  installment: 'Parcela',
  credit: 'Credito',
  iof: 'IOF',
}

const route = useRoute()
const paymentStore = usePaymentStore()
const statementStore = usePaymentStatementStore()
const templateStore = usePaymentTemplateStore()
const ownerStore = useOwnerStore()
const categoryStore = usePaymentCategoryStore()
const matchStore = useCategoryMatchStore()

const fileInput = ref<HTMLInputElement>()
const confirmDialog = ref<InstanceType<typeof ConfirmDialog>>()
const preview = ref<ParsedStatement | null>(null)
const updatePaymentValue = ref(true)
const search = ref('')
const categoryFilter = ref('')
/** Offer to repeat the last category change on the other items with the same description. */
const bulkOffer = ref<{
  description: string
  categoryId: string | undefined
  itemIds: string[]
} | null>(null)
const collapsedCards = reactive(new Set<string>())

const paymentId = computed(() => route.params.id as string)
const payment = computed(() => paymentStore.payments.find((p) => p.id === paymentId.value))
const statement = computed(() => statementStore.statements.find((s) => s.id === paymentId.value))

const title = computed(() => {
  const current = payment.value
  if (!current) return 'Pagamento'
  if (current.name) return current.name
  const template = current.templateId ? templateStore.getById(current.templateId) : undefined
  return template?.name ?? 'Pagamento'
})

onMounted(() => {
  paymentStore.loadAll()
  statementStore.loadAll()
  templateStore.loadAll()
  ownerStore.loadAll()
  categoryStore.loadAll()
})

function formatDate(date: Date): string {
  return date.toLocaleDateString('pt-BR')
}

function formatUsd(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'USD' })
}

/** The category an item counts under: its own, or the payment's when it has none. */
function effectiveCategoryId(item: PaymentStatementItem): string {
  return payment.value ? itemCategoryId(item, payment.value) : (item.categoryId ?? '')
}

function categoryName(categoryId: string): string {
  return categoryStore.getById(categoryId)?.name ?? 'Sem categoria'
}

function categoryColor(categoryId: string): string {
  return categoryStore.getById(categoryId)?.color ?? '#888'
}

/**
 * Santander prints one block per card, so its items are grouped by card. Other
 * invoices are organised by cardholder, with the card (often a virtual one,
 * different on every line) printed on each item -- those group by holder only.
 */
function groupsPerCard(issuer: string | undefined): boolean {
  return issuer === 'santander'
}

function cardKey(item: PaymentStatementItem, perCard: boolean): string {
  return perCard ? `${item.cardHolder}|${item.cardLast4}` : item.cardHolder
}

/**
 * Groups items by card or cardholder, keeping the groups in the order they
 * appear in `invoiceItems` (the invoice's own order).
 */
function groupByCard(
  items: PaymentStatementItem[],
  invoiceItems: PaymentStatementItem[],
  perCard: boolean,
): CardGroup[] {
  const order = [...new Set(invoiceItems.map((item) => cardKey(item, perCard)))]
  const groups = new Map<string, CardGroup>()
  for (const item of items) {
    const key = cardKey(item, perCard)
    let group = groups.get(key)
    if (!group) {
      group = {
        key,
        holder: item.cardHolder,
        last4: perCard ? item.cardLast4 : '',
        items: [],
        total: 0,
      }
      groups.set(key, group)
    }
    group.items.push(item)
  }
  return [...groups.values()]
    .map((group) => ({ ...group, total: statementItemsTotal(group.items) }))
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
}

function groupLabel(group: CardGroup): string {
  return group.last4 ? `${group.holder} · final ${group.last4}` : group.holder
}

const filteredItems = computed(() => {
  const items = statement.value?.items ?? []
  const term = search.value.trim().toLowerCase()
  return items.filter((item) => {
    const categoryId = effectiveCategoryId(item)
    if (categoryFilter.value && categoryId !== categoryFilter.value) return false
    if (!term) return true
    return (
      item.description.toLowerCase().includes(term) ||
      item.cardHolder.toLowerCase().includes(term) ||
      item.cardLast4.includes(term) ||
      categoryName(categoryId).toLowerCase().includes(term)
    )
  })
})

/** The whole invoice split by category, largest first. */
const categoryBreakdown = computed(() => {
  const groups = new Map<string, PaymentStatementItem[]>()
  for (const item of statement.value?.items ?? []) {
    const categoryId = effectiveCategoryId(item)
    groups.set(categoryId, [...(groups.get(categoryId) ?? []), item])
  }
  return [...groups.entries()]
    .map(([id, items]) => ({ id, count: items.length, total: statementItemsTotal(items) }))
    .sort((a, b) => b.total - a.total)
})

const { sortedItems, sortBy, sortClass } = useSortable(
  filteredItems,
  {
    date: (item) => item.date,
    description: (item) => item.description.toLowerCase(),
    category: (item) => categoryName(effectiveCategoryId(item)).toLowerCase(),
    installment: (item) => item.installment ?? '',
    kind: (item) => KIND_LABELS[item.kind],
    value: (item) => item.value,
  },
  { key: 'date' },
)

const cardGroups = computed(() =>
  groupByCard(
    sortedItems.value,
    statement.value?.items ?? [],
    groupsPerCard(statement.value?.issuer),
  ),
)
const filteredTotal = computed(() => statementItemsTotal(filteredItems.value))

const previewGroups = computed(() => {
  const items = preview.value?.items ?? []
  return groupByCard(items, items, groupsPerCard(preview.value?.issuer))
})

/** How far the payment's own total is from what the invoice says is due. */
const valueDifference = computed(() => {
  if (!payment.value || !statement.value) return 0
  return Math.round((lineTotal(payment.value) - statement.value.invoiceTotal) * 100) / 100
})

function toggleCard(key: string) {
  if (collapsedCards.has(key)) {
    collapsedCards.delete(key)
  } else {
    collapsedCards.add(key)
  }
}

async function handleFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = '' // lets the same file be picked again
  if (!file) return
  const parsed = await statementStore.parseFile(file)
  if (!parsed) return
  preview.value = parsed
  updatePaymentValue.value = true
}

function confirmImport() {
  if (!preview.value) return
  if (statementStore.importStatement(paymentId.value, preview.value, updatePaymentValue.value)) {
    preview.value = null
    collapsedCards.clear()
    search.value = ''
    categoryFilter.value = ''
    bulkOffer.value = null
  }
}

function handleCategoryChange(item: PaymentStatementItem, event: Event) {
  const categoryId = (event.target as HTMLSelectElement).value || undefined
  if (categoryId === item.categoryId) return
  if (!statementStore.setItemsCategory(paymentId.value, [item.id], categoryId)) return

  const target = categoryId ?? payment.value?.categoryId
  const key = matchKey(item.description)
  const others = (statement.value?.items ?? []).filter(
    (other) =>
      other.id !== item.id &&
      matchKey(other.description) === key &&
      effectiveCategoryId(other) !== target,
  )
  bulkOffer.value = others.length
    ? { description: item.description, categoryId, itemIds: others.map((other) => other.id) }
    : null
}

function applyBulkOffer() {
  const offer = bulkOffer.value
  if (!offer) return
  statementStore.setItemsCategory(paymentId.value, offer.itemIds, offer.categoryId)
  bulkOffer.value = null
}

function handleReapplyRules() {
  if (matchStore.reapplyToStatement(paymentId.value)) {
    bulkOffer.value = null
  }
}

function handleRemove() {
  statementStore.remove(paymentId.value)
  bulkOffer.value = null
  categoryFilter.value = ''
}
</script>

<template>
  <p class="text-[0.8125rem] text-text-muted mb-2">
    <RouterLink to="/payments" class="btn-link !px-0">Pagamentos</RouterLink>
    <span class="mx-1.5">/</span>{{ title }}
  </p>

  <template v-if="payment">
    <div class="flex items-center justify-between gap-3 flex-wrap mb-4">
      <h1 class="!mb-0">{{ title }}</h1>
      <div class="flex gap-2 flex-wrap">
        <RouterLink
          :to="{ name: 'payment-edit', params: { id: payment.id } }"
          class="btn btn-secondary"
        >
          Editar
        </RouterLink>
        <button
          type="button"
          class="btn"
          :disabled="statementStore.parsing"
          @click="fileInput?.click()"
        >
          {{ statementStore.parsing ? 'Lendo fatura...' : 'Importar fatura (PDF)' }}
        </button>
        <input
          ref="fileInput"
          type="file"
          accept="application/pdf,.pdf"
          class="hidden"
          @change="handleFileSelected"
        />
      </div>
    </div>

    <dl class="summary">
      <div>
        <dt>Total</dt>
        <dd class="text-base font-semibold">{{ formatCurrency(lineTotal(payment)) }}</dd>
      </div>
      <div>
        <dt>Status</dt>
        <dd>{{ STATUS_LABELS[payment.status] }}</dd>
      </div>
      <div>
        <dt>Data de pagamento</dt>
        <dd>{{ formatDate(payment.paymentDate) }}</dd>
      </div>
      <div>
        <dt>Categoria</dt>
        <dd>{{ categoryStore.getById(payment.categoryId)?.name ?? 'Sem categoria' }}</dd>
      </div>
      <div>
        <dt>Titular</dt>
        <dd>{{ ownerStore.getById(payment.ownerId)?.name ?? 'Desconhecido' }}</dd>
      </div>
      <div v-if="payment.notes">
        <dt>Observacoes</dt>
        <dd>{{ payment.notes }}</dd>
      </div>
    </dl>

    <!-- ── Import preview ─────────────────────────────────────────── -->
    <section v-if="preview" class="mt-5 p-5 bg-surface border border-primary rounded-lg">
      <h2 class="text-base !mb-1 !tracking-normal">Conferir fatura antes de importar</h2>
      <p class="text-sm text-text-muted mb-4">
        {{ preview.fileName }} &mdash; {{ preview.items.length }} lancamentos<template
          v-if="preview.dueDate"
        >
          , vencimento em {{ formatDate(preview.dueDate) }}</template
        >
      </p>

      <table class="!mt-0">
        <thead>
          <tr>
            <th>Cartao</th>
            <th class="text-right">Lancamentos</th>
            <th class="text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="group in previewGroups" :key="group.key">
            <td>{{ groupLabel(group) }}</td>
            <td class="text-right">{{ group.items.length }}</td>
            <td class="text-right">{{ formatCurrency(group.total) }}</td>
          </tr>
          <tr class="font-semibold">
            <td>Total da fatura</td>
            <td class="text-right">{{ preview.items.length }}</td>
            <td class="text-right">{{ formatCurrency(preview.invoiceTotal) }}</td>
          </tr>
        </tbody>
      </table>

      <p v-for="warning in preview.warnings" :key="warning" class="error">{{ warning }}</p>
      <p v-if="statement" class="text-sm text-text-secondary mt-3">
        Os {{ statement.items.length }} lancamentos importados anteriormente serao substituidos.
      </p>

      <label class="flex items-center gap-2 mt-4 text-sm !mb-0">
        <input v-model="updatePaymentValue" type="checkbox" class="!w-auto" />
        <span>
          Atualizar valor do pagamento para
          <strong>{{ formatCurrency(preview.invoiceTotal) }}</strong>
          (atual: {{ formatCurrency(lineTotal(payment)) }})
        </span>
      </label>

      <div class="flex gap-2 mt-5">
        <button type="button" class="btn" @click="confirmImport">Confirmar importacao</button>
        <button type="button" class="btn btn-secondary" @click="preview = null">Cancelar</button>
      </div>
    </section>

    <!-- ── Imported items ─────────────────────────────────────────── -->
    <template v-if="statement">
      <div class="flex items-end justify-between gap-3 flex-wrap mt-8 mb-3">
        <div>
          <h2 class="text-base !mb-1 !tracking-normal">Lancamentos da fatura</h2>
          <p class="text-[0.8125rem] text-text-muted">
            {{ statement.fileName }} &mdash; importada em {{ formatDate(statement.updatedAt) }}
          </p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            class="btn btn-secondary"
            title="Aplica as regras de categoria aos lancamentos desta fatura"
            @click="handleReapplyRules"
          >
            Reaplicar regras
          </button>
          <button type="button" class="btn-link danger" @click="confirmDialog?.open()">
            Remover fatura
          </button>
        </div>
      </div>

      <p v-if="valueDifference !== 0" class="error !mt-0 mb-3">
        O total do pagamento ({{ formatCurrency(lineTotal(payment)) }}) difere do total da fatura
        ({{ formatCurrency(statement.invoiceTotal) }}).
      </p>

      <section class="mb-4 p-4 px-5 bg-surface border border-border rounded-lg">
        <h3 class="text-[0.8125rem] font-semibold text-text-muted !mb-3">Por categoria</h3>
        <div class="flex flex-wrap gap-x-6 gap-y-2">
          <button
            v-for="entry in categoryBreakdown"
            :key="entry.id"
            type="button"
            class="category-chip"
            :class="{ active: categoryFilter === entry.id }"
            :title="categoryFilter === entry.id ? 'Mostrar todas' : 'Filtrar por esta categoria'"
            @click="categoryFilter = categoryFilter === entry.id ? '' : entry.id"
          >
            <span
              class="w-2.5 h-2.5 rounded-full shrink-0"
              :style="{ backgroundColor: categoryColor(entry.id) }"
            />
            <span class="font-medium">{{ categoryName(entry.id) }}</span>
            <span class="text-text-muted">{{ entry.count }}</span>
            <strong>{{ formatCurrency(entry.total) }}</strong>
          </button>
        </div>
      </section>

      <div class="flex items-center justify-between gap-3 flex-wrap mb-3">
        <div class="flex items-center gap-2 flex-wrap">
          <input
            v-model="search"
            type="search"
            placeholder="Buscar por descricao, categoria, titular ou cartao"
            class="!w-full sm:!w-80"
          />
          <select v-model="categoryFilter" class="select-compact" aria-label="Categoria">
            <option value="">Todas as categorias</option>
            <option v-for="entry in categoryBreakdown" :key="entry.id" :value="entry.id">
              {{ categoryName(entry.id) }}
            </option>
          </select>
        </div>
        <span class="text-sm text-text-secondary">
          <strong>{{ filteredItems.length }}</strong> lancamento(s) &mdash;
          <strong>{{ formatCurrency(filteredTotal) }}</strong>
        </span>
      </div>

      <div v-if="cardGroups.length" class="flex flex-col gap-4">
        <section
          v-for="group in cardGroups"
          :key="group.key"
          class="bg-surface border border-border rounded-lg overflow-hidden"
        >
          <header
            class="flex items-center justify-between px-5 py-3.5 cursor-pointer select-none transition-colors duration-[120ms] hover:bg-surface-hover"
            @click="toggleCard(group.key)"
          >
            <div class="flex items-center gap-2.5">
              <h3 class="text-[0.9375rem] font-semibold !mb-0">
                {{ groupLabel(group) }}
              </h3>
              <span
                class="text-xs font-semibold text-text-muted bg-black/[0.04] px-2 py-0.5 rounded-full"
              >
                {{ group.items.length }}
              </span>
            </div>
            <div class="flex items-center gap-3">
              <span class="text-sm font-semibold text-text-secondary">
                {{ formatCurrency(group.total) }}
              </span>
              <span
                class="text-xs text-text-muted transition-transform duration-200"
                :class="collapsedCards.has(group.key) ? '-rotate-90' : 'rotate-0'"
              >
                &#9662;
              </span>
            </div>
          </header>

          <div v-show="!collapsedCards.has(group.key)" class="overflow-x-auto">
            <table class="!mt-0 !border-0 !rounded-none border-t border-t-border">
              <thead>
                <tr>
                  <th :class="sortClass('date')" @click="sortBy('date')">Data</th>
                  <th :class="sortClass('description')" @click="sortBy('description')">
                    Descricao
                  </th>
                  <th :class="sortClass('category')" @click="sortBy('category')">Categoria</th>
                  <th :class="sortClass('installment')" @click="sortBy('installment')">Parcela</th>
                  <th :class="sortClass('kind')" @click="sortBy('kind')">Tipo</th>
                  <th :class="[sortClass('value'), 'text-right']" @click="sortBy('value')">
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="item in group.items"
                  :key="item.id"
                  :class="{ 'row-default': !item.categoryId }"
                >
                  <td class="whitespace-nowrap">{{ formatDate(item.date) }}</td>
                  <td>
                    {{ item.description }}
                    <span
                      v-if="!group.last4 && item.cardLast4"
                      class="block text-xs text-text-muted"
                    >
                      final {{ item.cardLast4 }}
                    </span>
                    <span v-if="item.valueUsd" class="block text-xs text-text-muted">
                      {{ formatUsd(item.valueUsd)
                      }}<template v-if="item.exchangeRate">
                        &middot; cotacao R$
                        {{
                          item.exchangeRate.toLocaleString('pt-BR', { minimumFractionDigits: 4 })
                        }}
                      </template>
                    </span>
                  </td>
                  <td>
                    <div class="flex items-center gap-1.5">
                      <span
                        class="w-2.5 h-2.5 rounded-full shrink-0"
                        :style="{ backgroundColor: categoryColor(effectiveCategoryId(item)) }"
                      />
                      <select
                        class="inline-input"
                        :value="item.categoryId ?? ''"
                        :aria-label="`Categoria de ${item.description}`"
                        @change="handleCategoryChange(item, $event)"
                      >
                        <option value="">Padrao ({{ categoryName(payment.categoryId) }})</option>
                        <option
                          v-for="cat in categoryStore.categories"
                          :key="cat.id"
                          :value="cat.id"
                        >
                          {{ cat.name }}
                        </option>
                      </select>
                    </div>
                  </td>
                  <td>{{ item.installment ?? '—' }}</td>
                  <td>{{ KIND_LABELS[item.kind] }}</td>
                  <td class="text-right whitespace-nowrap" :class="{ positive: item.value < 0 }">
                    {{ formatCurrency(item.value) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <p v-else class="text-sm text-text-muted">Nenhum lancamento encontrado para a busca.</p>

      <div
        v-if="bulkOffer"
        class="sticky bottom-0 bg-surface border border-primary rounded-lg px-5 py-3 mt-4 flex items-center justify-between gap-4 flex-wrap shadow-[0_-2px_12px_rgba(0,0,0,0.06)] z-50"
      >
        <div class="text-sm text-text-secondary">
          Aplicar
          <strong>{{ categoryName(bulkOffer.categoryId ?? payment.categoryId) }}</strong>
          aos outros <strong>{{ bulkOffer.itemIds.length }}</strong> lancamento(s) "{{
            bulkOffer.description
          }}"?
        </div>
        <div class="flex gap-2">
          <button type="button" class="btn" @click="applyBulkOffer">Aplicar</button>
          <button type="button" class="btn btn-secondary" @click="bulkOffer = null">
            Dispensar
          </button>
        </div>
      </div>
    </template>
    <p v-else-if="!preview" class="text-sm text-text-muted mt-8">
      Nenhuma fatura importada. Use "Importar fatura (PDF)" para anexar os lancamentos do cartao a
      este pagamento.
    </p>
  </template>
  <template v-else>
    <h1>Pagamento nao encontrado</h1>
    <RouterLink to="/payments" class="btn btn-secondary">Voltar para pagamentos</RouterLink>
  </template>

  <ConfirmDialog ref="confirmDialog" @confirm="handleRemove">
    Remover os lancamentos importados desta fatura? O pagamento sera mantido.
  </ConfirmDialog>
</template>

<style scoped>
@reference "../../assets/main.css";

.summary {
  @apply flex flex-wrap gap-x-8 gap-y-3 p-4 px-5 bg-surface border border-border rounded-lg;
}

.summary dt {
  @apply text-xs font-medium text-text-muted;
}

.summary dd {
  @apply text-sm text-text;
}

/* Items still on the payment's category stand out, so what is left to categorise is easy to spot. */
.row-default {
  @apply bg-[rgba(212,155,8,0.12)];
}

.row-default:hover {
  @apply bg-[rgba(212,155,8,0.2)];
}

.category-chip {
  @apply inline-flex items-center gap-1.5 px-2 py-1 -mx-2 text-[0.8125rem] text-text-secondary
         bg-transparent border-none rounded-sm cursor-pointer transition-colors duration-[120ms];
}

.category-chip:hover,
.category-chip.active {
  @apply bg-primary-dim;
}

.inline-input {
  @apply w-full min-w-[130px] px-1.5 py-1 text-[0.8125rem] border border-border rounded-sm bg-bg text-text;
}

select.inline-input {
  @apply pr-6;
  background-position: right 0.375rem center;
}
</style>
