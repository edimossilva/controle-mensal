export interface PaymentTemplate {
  id: string
  name: string
  description?: string
  dueDateDay?: number
  availableDateDay?: number
  value: number
  quantity: number
  website?: string
  websiteUsername?: string
  websitePassword?: string
  active: boolean
  ownerId: string
  categoryId: string
}

export interface CreatePaymentTemplateInput {
  name: string
  description?: string
  dueDateDay?: number
  availableDateDay?: number
  value: number
  quantity?: number
  website?: string
  websiteUsername?: string
  websitePassword?: string
  active?: boolean
  ownerId: string
  categoryId: string
}

export function createPaymentTemplate(input: CreatePaymentTemplateInput): PaymentTemplate {
  return {
    id: crypto.randomUUID(),
    ...input,
    quantity: input.quantity ?? 1,
    active: input.active ?? true,
  }
}

/**
 * Templates offered when linking a payment to a model: only the active ones,
 * plus `selectedId` when it points at an inactive template, so editing a
 * payment already linked to a deactivated model does not drop the link.
 */
export function selectablePaymentTemplates(
  templates: PaymentTemplate[],
  selectedId?: string,
): PaymentTemplate[] {
  const active = templates.filter((t) => t.active)
  if (!selectedId || active.some((t) => t.id === selectedId)) return active
  const selected = templates.find((t) => t.id === selectedId)
  return selected ? [...active, selected] : active
}
