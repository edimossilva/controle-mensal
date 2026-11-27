import { Timestamp, type DocumentData, type Firestore } from 'firebase/firestore'
import type { PaymentStatement, PaymentStatementItem, StatementItemKind } from '@/entities'
import type { PaymentStatementRepository } from '@/usecases/ports'
import { FirestoreRepository } from './firestore-repository'

function serializeItem(item: PaymentStatementItem): DocumentData {
  return {
    id: item.id,
    cardHolder: item.cardHolder,
    cardLast4: item.cardLast4,
    kind: item.kind,
    date: Timestamp.fromDate(item.date),
    description: item.description,
    installment: item.installment ?? null,
    value: item.value,
    valueUsd: item.valueUsd ?? null,
    exchangeRate: item.exchangeRate ?? null,
    categoryId: item.categoryId ?? null,
  }
}

function deserializeItem(data: DocumentData): PaymentStatementItem {
  return {
    id: data.id as string,
    cardHolder: data.cardHolder as string,
    cardLast4: data.cardLast4 as string,
    kind: data.kind as StatementItemKind,
    date: (data.date as Timestamp).toDate(),
    description: data.description as string,
    installment: (data.installment as string) ?? undefined,
    value: data.value as number,
    valueUsd: (data.valueUsd as number) ?? undefined,
    exchangeRate: (data.exchangeRate as number) ?? undefined,
    categoryId: (data.categoryId as string) ?? undefined,
  }
}

function serialize(statement: PaymentStatement): DocumentData {
  return {
    id: statement.id,
    issuer: statement.issuer,
    fileName: statement.fileName,
    invoiceTotal: statement.invoiceTotal,
    dueDate: statement.dueDate ? Timestamp.fromDate(statement.dueDate) : null,
    items: statement.items.map(serializeItem),
    createdAt: Timestamp.fromDate(statement.createdAt),
    updatedAt: Timestamp.fromDate(statement.updatedAt),
  }
}

function deserialize(data: DocumentData): PaymentStatement {
  return {
    id: data.id as string,
    issuer: data.issuer as string,
    fileName: data.fileName as string,
    invoiceTotal: data.invoiceTotal as number,
    dueDate: data.dueDate ? (data.dueDate as Timestamp).toDate() : undefined,
    items: ((data.items as DocumentData[]) ?? []).map(deserializeItem),
    createdAt: (data.createdAt as Timestamp).toDate(),
    updatedAt: (data.updatedAt as Timestamp).toDate(),
  }
}

export class FirestorePaymentStatementRepository
  extends FirestoreRepository<PaymentStatement>
  implements PaymentStatementRepository
{
  constructor(db: Firestore, userId: string) {
    super(db, userId, 'paymentStatements', serialize, deserialize)
  }
}
