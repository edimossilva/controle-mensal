export type StatementItemKind = 'expense' | 'installment' | 'credit' | 'iof'

/** One line of a credit-card invoice, attached to the payment that settles the invoice. */
export interface PaymentStatementItem {
  id: string
  cardHolder: string
  cardLast4: string
  kind: StatementItemKind
  /** Purchase date. Invoices print only day/month, so the year is inferred by the parser. */
  date: Date
  description: string
  /** Installment as printed on the invoice, e.g. '03/05'. */
  installment?: string
  /** Amount in BRL; negative for credits. */
  value: number
  valueUsd?: number
  exchangeRate?: number
  /** Category chosen for this item. When unset, the item follows its payment's category. */
  categoryId?: string
}

/** The line items imported from an invoice. Its id is the id of the payment it belongs to. */
export interface PaymentStatement {
  id: string
  issuer: string
  fileName: string
  /** Total due as printed on the invoice. */
  invoiceTotal: number
  dueDate?: Date
  items: PaymentStatementItem[]
  createdAt: Date
  updatedAt: Date
}

/** What a parser extracts from an invoice file, before it is attached to a payment. */
export interface ParsedStatement {
  issuer: string
  fileName: string
  invoiceTotal: number
  dueDate?: Date
  items: PaymentStatementItem[]
  /** Portuguese messages about anything that did not add up while parsing. */
  warnings: string[]
}

export function createPaymentStatement(
  paymentId: string,
  parsed: ParsedStatement,
): PaymentStatement {
  const now = new Date()
  return {
    id: paymentId,
    issuer: parsed.issuer,
    fileName: parsed.fileName,
    invoiceTotal: parsed.invoiceTotal,
    dueDate: parsed.dueDate,
    items: parsed.items,
    createdAt: now,
    updatedAt: now,
  }
}

/** Sum of the items in BRL, rounded to cents. */
export function statementItemsTotal(items: { value: number }[]): number {
  return Math.round(items.reduce((sum, item) => sum + item.value, 0) * 100) / 100
}

/** The category an item counts under: its own when set, otherwise its payment's. */
export function itemCategoryId(
  item: { categoryId?: string },
  payment: { categoryId: string },
): string {
  return item.categoryId ?? payment.categoryId
}
