<script setup lang="ts">
import { ref, watch } from 'vue'
import { formatAmount, parseCurrency } from '@/utils/currency'

const model = defineModel<number>({ required: true })
defineProps<{ id?: string; required?: boolean }>()

const display = ref(formatAmount(model.value))
const focused = ref(false)

// External assignments (edit-mode load, template pick, startEdit) refresh the
// display, but never while the user is mid-typing: onInput writes model, which
// re-triggers this watcher and would otherwise reformat a half-typed string.
watch(model, (value) => {
  if (focused.value) return
  display.value = formatAmount(value)
})

// `display` is bound with v-model, so the DOM value and the ref never diverge
// and the caret is left alone -- which is why nothing is reformatted here.
// Reads from the event rather than `display`, whose update order relative to
// this listener is not guaranteed.
function onInput(event: Event) {
  const parsed = parseCurrency((event.target as HTMLInputElement).value)
  // Unparseable text must clear the model rather than leave the previous
  // amount in place: the inline editor in PaymentListView saves on Enter
  // without ever firing blur, and would otherwise store a stale value.
  model.value = parsed ?? 0
}

function onFocus(event: FocusEvent) {
  focused.value = true
  ;(event.target as HTMLInputElement).select()
}

function onBlur() {
  focused.value = false
  const parsed = parseCurrency(display.value)
  if (parsed === null) {
    model.value = 0
    display.value = ''
    return
  }
  model.value = parsed
  display.value = formatAmount(parsed)
}
</script>

<template>
  <!-- The input must stay the root element: global `input` styles and the
       parent's scoped `.inline-input` rule both reach it only as the root. -->
  <input
    :id="id"
    v-model="display"
    :required="required"
    type="text"
    inputmode="decimal"
    autocomplete="off"
    @input="onInput"
    @focus="onFocus"
    @blur="onBlur"
  />
</template>
