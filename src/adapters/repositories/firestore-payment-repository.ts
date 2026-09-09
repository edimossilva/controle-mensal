import { Timestamp, type DocumentData, type Firestore } from 'firebase/firestore'
import type { Payment, PaymentStatus } from '@/entities'
import type { PaymentRepository } from '@/usecases/ports'
import { FirestoreRepository } from './firestore-repository'

function serialize(payment: Payment): DocumentData {
  return {
    id: payment.id,
    templateId: payment.templateId ?? null,
    name: payment.name ?? null,
    paymentDate: Timestamp.fromDate(payment.paymentDate),
    dueDateDay: payment.dueDateDay ?? null,
    availableDate: payment.availableDate ? Timestamp.fromDate(payment.availableDate) : null,
    value: payment.value,
    quantity: payment.quantity,
    status: payment.status,
    ownerId: payment.ownerId,
    categoryId: payment.categoryId,
    notes: payment.notes ?? null,
    createdAt: Timestamp.fromDate(payment.createdAt),
    updatedAt: Timestamp.fromDate(payment.updatedAt),
  }
}

function deserialize(data: DocumentData): Payment {
  return {
    id: data.id as string,
    templateId: (data.templateId as string) ?? undefined,
    name: (data.name as string) ?? undefined,
    paymentDate: (data.paymentDate as Timestamp).toDate(),
    dueDateDay: (data.dueDateDay as number) ?? undefined,
    availableDate: data.availableDate ? (data.availableDate as Timestamp).toDate() : undefined,
    value: data.value as number,
    quantity: (data.quantity as number) ?? 1,
    status: data.status as PaymentStatus,
    ownerId: data.ownerId as string,
    categoryId: (data.categoryId as string) ?? '',
    notes: (data.notes as string) ?? undefined,
    createdAt: (data.createdAt as Timestamp).toDate(),
    updatedAt: (data.updatedAt as Timestamp).toDate(),
  }
}

export class FirestorePaymentRepository
  extends FirestoreRepository<Payment>
  implements PaymentRepository
{
  constructor(db: Firestore, userId: string) {
    super(db, userId, 'payments', serialize, deserialize)
  }

  getByTemplateId(templateId: string): Payment[] {
    return this.getAll().filter((p) => p.templateId === templateId)
  }

  getByOwnerId(ownerId: string): Payment[] {
    return this.getAll().filter((p) => p.ownerId === ownerId)
  }

  getByCategoryId(categoryId: string): Payment[] {
    return this.getAll().filter((p) => p.categoryId === categoryId)
  }
}
