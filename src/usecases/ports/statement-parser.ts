import type { ParsedStatement } from '@/entities'

/** Reads an invoice file. Rejects with a Portuguese message when the file is not a known invoice. */
export interface StatementParser {
  parse(data: ArrayBuffer, fileName: string): Promise<ParsedStatement>
}
