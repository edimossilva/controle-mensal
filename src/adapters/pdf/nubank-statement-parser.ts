import type { ParsedStatement, PaymentStatementItem } from '@/entities'
import { parseCurrency } from '@/utils/currency'
import {
  NOT_AN_INVOICE,
  amounts,
  compact,
  purchaseDate,
  reconciliationWarnings,
  type StatementSection,
} from './statement-parsing'

const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']
const MONTH = MONTHS.join('|')

/** Nubank writes negatives with a real minus sign (U+2212) in some places and a hyphen in others. */
const MINUS = '[\u2212-]'

/** '30 SET [•••• 9782] Amazon - Parcela 3/6 R$ 38,27' -- the card is absent on NuPay lines. */
const ITEM = new RegExp(
  `^(\\d{2}) (${MONTH}) (?:\\S{4} (\\d{4}) )?(.+?) (${MINUS})?R\\$ ?([\\d.]+,\\d{2})$`,
)

/** 'Edimo Sousa Silva R$ 2.064,64', 'Compras de Paloma L O Alves R$ 144,58', 'Pagamentos -R$ 3.402,97' */
const SECTION = new RegExp(`^(?:Compras de )?(.+?) (${MINUS})?R\\$ ?([\\d.]+,\\d{2})$`)

const INSTALLMENT = /\s+-\s+Parcela (\d+)\/(\d+)$/i

const DUE_DATE = new RegExp(`vencimento:? (\\d{2}) (${MONTH}) (\\d{4})`, 'i')

function findDueDate(lines: string[]): Date | undefined {
  for (const line of lines) {
    const match = DUE_DATE.exec(line)
    if (match) {
      return new Date(Number(match[3]), MONTHS.indexOf(match[2]!.toUpperCase()), Number(match[1]))
    }
  }
  return undefined
}

function findInvoiceTotal(lines: string[]): number | undefined {
  for (const line of lines) {
    if (compact(line).startsWith('totalapagar')) return amounts(line)[0]
  }
  return undefined
}

function pad(value: string): string {
  return value.padStart(2, '0')
}

/** Turns the text lines of a Nubank credit-card invoice into line items. */
export function parseNubankLines(lines: string[], fileName: string): ParsedStatement {
  const dueDate = findDueDate(lines)
  const invoiceTotal = findInvoiceTotal(lines)
  const reference = dueDate ?? new Date()

  const items: PaymentStatementItem[] = []
  const sections: StatementSection[] = []
  let holder: string | undefined
  let section: StatementSection | undefined
  let inTransactions = false

  for (const line of lines) {
    if (compact(line).startsWith('transacoes')) {
      inTransactions = true
      continue
    }
    if (!inTransactions) continue

    const match = ITEM.exec(line)
    if (!match) {
      const header = SECTION.exec(line)
      if (!header) continue
      // The payments block is last month's settlement, not part of this invoice.
      if (compact(header[1]!) === 'pagamentos') {
        holder = undefined
        section = undefined
        continue
      }
      holder = header[1]!.trim().toUpperCase()
      section = {
        label: holder,
        read: 0,
        declared: parseCurrency(header[3]!) ?? undefined,
      }
      sections.push(section)
      continue
    }
    if (!holder || !section) continue

    const [, day, month, cardLast4, rawDescription, minus, amount] = match
    const absolute = parseCurrency(amount!)
    if (absolute === null) continue
    const value = minus ? -absolute : absolute

    // The installment is kept apart from the name, so the same merchant reads
    // the same every month and a category rule learned for it keeps matching.
    const installment = INSTALLMENT.exec(rawDescription!)
    const description = rawDescription!.replace(INSTALLMENT, '').trim()

    items.push({
      id: String(items.length + 1),
      cardHolder: holder,
      cardLast4: cardLast4 ?? '',
      kind: value < 0 ? 'credit' : installment ? 'installment' : 'expense',
      date: purchaseDate(Number(day), MONTHS.indexOf(month!) + 1, reference),
      description,
      installment: installment ? `${pad(installment[1]!)}/${pad(installment[2]!)}` : undefined,
      value,
    })
    section.read += value
  }

  if (items.length === 0 || invoiceTotal === undefined) {
    throw new Error(NOT_AN_INVOICE)
  }

  return {
    issuer: 'nubank',
    fileName,
    invoiceTotal,
    dueDate,
    items,
    warnings: reconciliationWarnings(sections, items, invoiceTotal),
  }
}
