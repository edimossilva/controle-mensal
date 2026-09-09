export type PaymentStatus = 'pending' | 'paid' | 'skipped'

export interface Payment {
  id: string
  templateId?: string
  name?: string
  paymentDate: Date
  dueDateDay?: number
  availableDate?: Date
  value: number
  quantity: number
  status: PaymentStatus
  ownerId: string
  categoryId: string
  notes?: string
  createdAt: Date
  updatedAt: Date
}

export interface CreatePaymentInput {
  templateId?: string
  name?: string
  paymentDate: Date
  dueDateDay?: number
  availableDate?: Date
  value: number
  quantity?: number
  status?: PaymentStatus
  ownerId: string
  categoryId: string
  notes?: string
}

export function createPayment(input: CreatePaymentInput): Payment {
  const now = new Date()
  return {
    id: crypto.randomUUID(),
    ...input,
    status: input.status ?? 'pending',
    quantity: input.quantity ?? 1,
    createdAt: now,
    updatedAt: now,
  }
}
