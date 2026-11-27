import type { PaymentStatementItem } from '@/entities'
import { statementItemsTotal } from '@/entities'
import { formatCurrency, parseCurrency } from '@/utils/currency'

export const NOT_AN_INVOICE =
  'Nao foi possivel ler a fatura. Apenas faturas do Santander e do Nubank em PDF sao suportadas.'

const AMOUNT = /-?[\d.]+,\d{2,}/g

/** Lowercased, without accents or spaces: headings come out of the PDF with uneven spacing. */
export function compact(line: string): string {
  return line
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase()
}

/** Every pt-BR amount on a line, in the order they appear. */
export function amounts(line: string): number[] {
  return (line.match(AMOUNT) ?? []).map((raw) => parseCurrency(raw)).filter((n) => n !== null)
}

/**
 * Invoices print purchases as day/month only. A purchase can't be later than
 * the due date, so a month after the due month belongs to the previous year.
 */
export function purchaseDate(day: number, month: number, reference: Date): Date {
  const year =
    month - 1 > reference.getMonth() ? reference.getFullYear() - 1 : reference.getFullYear()
  return new Date(year, month - 1, day)
}

/** A block of the invoice that prints its own subtotal, to check the items against. */
export interface StatementSection {
  /** How the section is named in a warning, e.g. 'Cartao final 9985'. */
  label: string
  /** Sum of the items read for the section that its printed subtotal covers. */
  read: number
  declared?: number
}

/** Portuguese warnings for every subtotal, and the invoice total, the items read do not match. */
export function reconciliationWarnings(
  sections: StatementSection[],
  items: PaymentStatementItem[],
  invoiceTotal: number,
): string[] {
  const warnings: string[] = []
  for (const section of sections) {
    const read = Math.round(section.read * 100) / 100
    if (section.declared !== undefined && section.declared !== read) {
      warnings.push(
        `${section.label}: a fatura informa ${formatCurrency(section.declared)}, ` +
          `mas os lancamentos lidos somam ${formatCurrency(read)}.`,
      )
    }
  }
  const itemsTotal = statementItemsTotal(items)
  if (itemsTotal !== invoiceTotal) {
    warnings.push(
      `Os lancamentos lidos somam ${formatCurrency(itemsTotal)}, ` +
        `mas o total da fatura e ${formatCurrency(invoiceTotal)}.`,
    )
  }
  return warnings
}
