import type { ParsedStatement } from '@/entities'
import type { StatementParser } from '@/usecases/ports'
import { parseNubankLines } from './nubank-statement-parser'
import { extractPdfPages, groupTextLines, singleColumnLines, type PdfPage } from './pdf-text-lines'
import { parseSantanderLines } from './santander-statement-parser'
import { NOT_AN_INVOICE, compact } from './statement-parsing'

export type InvoiceIssuer = 'santander' | 'nubank'

/** Tells which bank issued an invoice from the words on its pages. */
export function detectIssuer(pages: PdfPage[]): InvoiceIssuer | undefined {
  const text = compact(pages.flatMap((page) => page.items.map((item) => item.text)).join(' '))
  // Checked first: a Nubank invoice never mentions Santander, while the reverse is not a given.
  if (text.includes('nubank')) return 'nubank'
  if (text.includes('santander')) return 'santander'
  return undefined
}

/** Parses the positioned text of an invoice with the parser for the bank that issued it. */
export function parseInvoicePages(pages: PdfPage[], fileName: string): ParsedStatement {
  switch (detectIssuer(pages)) {
    case 'nubank':
      // One column: every line reads straight across the page.
      return parseNubankLines(
        pages.flatMap((page) => singleColumnLines(page.items)),
        fileName,
      )
    case 'santander':
      // Two columns of transactions per page.
      return parseSantanderLines(
        pages.flatMap((page) => groupTextLines(page.items, page.width)),
        fileName,
      )
    default:
      throw new Error(NOT_AN_INVOICE)
  }
}

/** Reads a credit-card invoice PDF from any of the supported banks. */
export class InvoiceStatementParser implements StatementParser {
  async parse(data: ArrayBuffer, fileName: string): Promise<ParsedStatement> {
    let pages: PdfPage[]
    try {
      pages = await extractPdfPages(data)
    } catch (error) {
      console.error('Failed to read PDF:', error)
      throw new Error(NOT_AN_INVOICE)
    }
    return parseInvoicePages(pages, fileName)
  }
}
