<script setup lang="ts">
import type { Payment } from '@/entities'
import { lineTotal } from '@/entities'
import { formatCurrency } from '@/utils/currency'
import type { ComparisonSide } from '@/usecases'

const props = defineProps<{ side: ComparisonSide | null }>()
const emit = defineEmits<{ edit: [payment: Payment]; create: [] }>()

/**
 * A side usually holds a single payment, so its entry reads as the plain
 * amount. Only when several payments collapsed into the same row does the date
 * come along to tell them apart -- the total then sits above the list.
 */
function entryLabel(payment: Payment): string {
  const amount = formatCurrency(lineTotal(payment))
  if ((props.side?.payments.length ?? 0) < 2) return amount
  const date = payment.paymentDate.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  })
  return `${date} · ${amount}`
}
</script>

<template>
  <template v-if="props.side">
    <div v-if="props.side.payments.length > 1" class="flex items-center gap-1 mb-0.5">
      <span class="font-semibold">{{ formatCurrency(props.side.total) }}</span>
      <span class="count-pill">{{ props.side.payments.length }}</span>
    </div>
    <div class="flex flex-col items-start">
      <button
        v-for="payment in props.side.payments"
        :key="payment.id"
        type="button"
        class="payment-link"
        :class="{ 'text-xs': props.side.payments.length > 1 }"
        title="Editar pagamento"
        @click="emit('edit', payment)"
      >
        {{ entryLabel(payment) }}
      </button>
    </div>
  </template>
  <button
    v-else
    type="button"
    class="absent-pill"
    title="Criar copiando os valores do outro mes"
    @click="emit('create')"
  >
    Ausente
  </button>
</template>

<style scoped>
@reference "../assets/main.css";

/* Sits inside a table cell, so it stays inline-sized rather than filling it. */
.payment-link {
  @apply bg-transparent border-none font-sans text-sm text-text text-left cursor-pointer
         px-1 -mx-1 py-0.5 rounded-sm transition-[color,background] duration-[120ms];
}

.payment-link:hover {
  @apply text-primary bg-primary-dim;
}

.count-pill {
  @apply text-xs font-semibold text-text-muted bg-black/[0.04] px-2 py-0.5 rounded-full;
}

/* Clickable: it creates the missing payment from the one on the same row. */
.absent-pill {
  @apply inline-block font-sans text-xs font-semibold text-text-muted bg-black/[0.04]
         border-none px-2 py-0.5 rounded-full cursor-pointer
         transition-[color,background] duration-[120ms];
}

.absent-pill:hover {
  @apply text-primary bg-primary-dim;
}
</style>
