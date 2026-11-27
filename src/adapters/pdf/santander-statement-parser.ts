import type { ParsedStatement, PaymentStatementItem, StatementItemKind } from '@/entities'
import { statementItemsTotal } from '@/entities'
import type { StatementParser } from '@/usecases/ports'
import { formatCurrency, parseCurrency } from '@/utils/currency'
import { extractPdfTextLines } from './pdf-text-lines'

const NOT_AN_INVOICE =
  'Nao foi possivel ler a fatura. Apenas faturas do Santander em PDF sao suportadas.'

/** 'EDIMO SOUSA SILVA - 5480 XXXX XXXX 9985', optionally preceded by the virtual-card '@'. */
const CARD_HEADER = /^(?:@\s*)?(.+?)\s*-\s*\d{4}\s*X{4}\s*X{4}\s*(\d{4})$/

/** [icon] dd/mm description [installment nn/nn] amount-in-BRL [amount-in-USD] */
const ITEM =
  /^(?:\S\s+)?(\d{2})\/(\d{2})\s+(.+?)(?:\s+(\d{2}\/\d{2}))?\s+(-?[\d.]+,\d{2})(?:\s+(-?[\d.]+,\d{2}))?$/

const AMOUNT = /-?[\d.]+,\d{2,}/g

const SECTION_KINDS: Record<string, StatementItemKind> = {
  despesas: 'expense',
  parcelamentos: 'installment',
  pagamentoedemaiscreditos: 'credit',
}

/** Lowercased, without accents or spaces: headings come out of the PDF with uneven spacing. */
function compact(line: string): string {
  return line.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '').toLowerCase()
}

function amounts(line: string): number[] {
  return (line.match(AMOUNT) ?? []).map((raw) => parseCurrency(raw)).filter((n) => n !== null)
}

function findDueDate(lines: string[]): Date | undefined {
  for (let i = 0; i < lines.length - 1; i++) {
    if (!compact(lines[i]!).includes('vencimento')) continue
    const match = /(\d{2})\/(\d{2})\/(\d{4})/.exec(lines[i + 1]!)
    if (match) return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]))
  }
  return undefined
}

function findInvoiceTotal(lines: string[]): number | undefined {
  for (const label of ['saldodestafatura', 'pagamentototal', 'totalapagar']) {
    for (let i = 0; i < lines.length; i++) {
      if (!compact(lines[i]!).includes(label)) continue
      const found = amounts(lines[i]!)[0] ?? amounts(lines[i + 1] ?? '')[0]
      if (found !== undefined) return found
    }
  }
  return undefined
}

/**
 * Invoices print purchases as day/month only. A purchase can't be later than
 * the due date, so a month after the due month belongs to the previous year.
 */
function purchaseDate(day: number, month: number, reference: Date): Date {
  const year =
    month - 1 > reference.getMonth() ? reference.getFullYear() - 1 : reference.getFullYear()
  return new Date(year, month - 1, day)
}

interface CardSection {
  holder: string
  last4: string
  /** Sum of the card's charges, credits excluded -- what 'VALOR TOTAL' prints. */
  charged: number
  declared?: number
}

/** Turns the text lines of a Santander credit-card invoice into line items. */
export function parseSantanderLines(lines: string[], fileName: string): ParsedStatement {
  const dueDate = findDueDate(lines)
  const invoiceTotal = findInvoiceTotal(lines)
  const reference = dueDate ?? new Date()

  const items: PaymentStatementItem[] = []
  const cards: CardSection[] = []
  let card: CardSection | undefined
  let kind: StatementItemKind = 'expense'
  let inDetails = false

  function addItem(item: Omit<PaymentStatementItem, 'id' | 'cardHolder' | 'cardLast4'>) {
    if (!card) return
    items.push({
      id: String(items.length + 1),
      cardHolder: card.holder,
      cardLast4: card.last4,
      ...item,
    })
    if (item.kind !== 'credit') card.charged += item.value
  }

  for (const line of lines) {
    const key = compact(line)
    if (key.startsWith('detalhamentodafatura')) {
      inDetails = true
      continue
    }
    if (key.startsWith('resumodafatura')) break
    if (!inDetails) continue

    const header = CARD_HEADER.exec(line)
    if (header) {
      card = { holder: header[1]!.trim(), last4: header[2]!, charged: 0 }
      cards.push(card)
      kind = 'expense'
      continue
    }
    if (!card) continue

    const sectionKind = SECTION_KINDS[key]
    if (sectionKind) {
      kind = sectionKind
      continue
    }

    if (key.startsWith('valortotal')) {
      card.declared = amounts(line)[0]
      continue
    }

    const previous = items[items.length - 1]
    if (key.startsWith('cotacaodolar')) {
      // Rates carry four decimals, which parseCurrency would round away.
      const rate = /(\d+),(\d+)\s*$/.exec(line)
      if (previous && rate) previous.exchangeRate = Number(`${rate[1]}.${rate[2]}`)
      continue
    }
    if (key.startsWith('iofdespesanoexterior')) {
      const value = amounts(line)[0]
      if (previous && value !== undefined) {
        addItem({
          kind: 'iof',
          date: previous.date,
          description: `IOF - ${previous.description}`,
          value,
        })
      }
      continue
    }

    const match = ITEM.exec(line)
    if (!match) continue
    const [, day, month, description, installment, brl, usd] = match
    const value = parseCurrency(brl!)
    if (value === null) continue
    // Last month's settlement shows up among the credits; it is not part of this invoice.
    if (kind === 'credit' && compact(description!).startsWith('pagamentodefatura')) continue

    addItem({
      kind,
      date: purchaseDate(Number(day), Number(month), reference),
      description: description!.trim(),
      installment,
      value,
      valueUsd: usd ? (parseCurrency(usd) ?? undefined) : undefined,
    })
  }

  if (items.length === 0 || invoiceTotal === undefined) {
    throw new Error(NOT_AN_INVOICE)
  }

  const warnings: string[] = []
  for (const section of cards) {
    const charged = Math.round(section.charged * 100) / 100
    if (section.declared !== undefined && section.declared !== charged) {
      warnings.push(
        `Cartao final ${section.last4}: a fatura informa ${formatCurrency(section.declared)}, ` +
          `mas os lancamentos lidos somam ${formatCurrency(charged)}.`,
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

  return { issuer: 'santander', fileName, invoiceTotal, dueDate, items, warnings }
}

export class SantanderStatementParser implements StatementParser {
  async parse(data: ArrayBuffer, fileName: string): Promise<ParsedStatement> {
    let lines: string[]
    try {
      lines = await extractPdfTextLines(data)
    } catch (error) {
      console.error('Failed to read PDF:', error)
      throw new Error(NOT_AN_INVOICE)
    }
    return parseSantanderLines(lines, fileName)
  }
}
