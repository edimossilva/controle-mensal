import type { ParsedStatement, PaymentStatement, PaymentStatementItem } from '@/entities'
import {
  createCategoryMatch,
  createPaymentStatement,
  findCategoryMatch,
  matchKey,
} from '@/entities'
import type {
  CategoryMatchRepository,
  PaymentCategoryRepository,
  PaymentRepository,
  PaymentStatementRepository,
} from './ports'
import type { UseCaseResult } from './payment-usecases'
import { validatePositiveAmount } from './validation'

export interface ImportStatementOptions {
  /** Also set the payment's value to the invoice total (and its quantity to 1). */
  updatePaymentValue: boolean
}

/** Identifies the same invoice line across two imports of the same invoice. */
function itemKey(item: PaymentStatementItem): string {
  return [
    item.cardLast4,
    item.date.getTime(),
    item.description,
    item.installment ?? '',
    item.value,
  ].join('|')
}

export class PaymentStatementUseCases {
  constructor(
    private statementRepo: PaymentStatementRepository,
    private paymentRepo: PaymentRepository,
    private categoryRepo: PaymentCategoryRepository,
    private matchRepo: CategoryMatchRepository,
  ) {}

  getAll(): PaymentStatement[] {
    return this.statementRepo.getAll()
  }

  getByPaymentId(paymentId: string): PaymentStatement | undefined {
    return this.statementRepo.getById(paymentId)
  }

  /**
   * Attaches the parsed invoice to the payment, replacing any invoice imported
   * before. `matched` is how many items got their category from a rule.
   */
  importStatement(
    paymentId: string,
    parsed: ParsedStatement,
    options: ImportStatementOptions,
  ): UseCaseResult & { matched?: number } {
    const payment = this.paymentRepo.getById(paymentId)
    if (!payment) {
      return { success: false, error: 'Pagamento nao encontrado.' }
    }
    if (parsed.items.length === 0) {
      return { success: false, error: 'Nenhum lancamento encontrado na fatura.' }
    }
    if (options.updatePaymentValue) {
      const totalError = validatePositiveAmount(parsed.invoiceTotal, 'Total da fatura')
      if (totalError) {
        return { success: false, error: totalError }
      }
    }

    const existing = this.statementRepo.getById(paymentId)
    const kept = existing ? this.keepCategories(parsed.items, existing.items) : parsed.items
    const rules = this.matchRepo.getAll()
    let matched = 0
    const items = kept.map((item) => {
      if (item.categoryId) return item
      const rule = findCategoryMatch(item.description, rules)
      if (!rule || !this.categoryRepo.getById(rule.categoryId)) return item
      matched++
      return { ...item, categoryId: rule.categoryId }
    })
    const statement = createPaymentStatement(paymentId, { ...parsed, items })
    if (existing) {
      this.statementRepo.update({ ...statement, createdAt: existing.createdAt })
    } else {
      this.statementRepo.create(statement)
    }

    if (options.updatePaymentValue) {
      this.paymentRepo.update({
        ...payment,
        value: parsed.invoiceTotal,
        quantity: 1,
        updatedAt: new Date(),
      })
    }
    return { success: true, matched }
  }

  /** Sets the category of some items; `undefined` sends them back to the payment's category. */
  setItemsCategory(
    paymentId: string,
    itemIds: string[],
    categoryId: string | undefined,
  ): UseCaseResult {
    const statement = this.statementRepo.getById(paymentId)
    if (!statement) {
      return { success: false, error: 'Fatura nao encontrada.' }
    }
    if (categoryId !== undefined && !this.categoryRepo.getById(categoryId)) {
      return { success: false, error: 'Categoria nao encontrada.' }
    }
    const targets = new Set(itemIds)
    this.statementRepo.update({
      ...statement,
      items: statement.items.map((item) => (targets.has(item.id) ? { ...item, categoryId } : item)),
      updatedAt: new Date(),
    })
    const descriptions = statement.items
      .filter((item) => targets.has(item.id))
      .map((item) => item.description)
    this.rememberChoice(descriptions, categoryId)
    return { success: true }
  }

  remove(paymentId: string): UseCaseResult {
    if (!this.statementRepo.getById(paymentId)) {
      return { success: false, error: 'Fatura nao encontrada.' }
    }
    this.statementRepo.delete(paymentId)
    return { success: true }
  }

  /**
   * Keeps the exact-name rules in step with what the user picks, so the next
   * invoice arrives already categorised: a chosen category creates or updates
   * the rule for that description, and going back to the default removes it.
   */
  private rememberChoice(descriptions: string[], categoryId: string | undefined): void {
    const exactRules = new Map(
      this.matchRepo
        .getAll()
        .filter((rule) => rule.matchType === 'exact')
        .map((rule) => [matchKey(rule.pattern), rule]),
    )
    const handled = new Set<string>()
    for (const description of descriptions) {
      const key = matchKey(description)
      if (key === '' || handled.has(key)) continue
      handled.add(key)
      const rule = exactRules.get(key)
      if (categoryId === undefined) {
        if (rule) this.matchRepo.delete(rule.id)
      } else if (!rule) {
        this.matchRepo.create(
          createCategoryMatch({ pattern: description, matchType: 'exact', categoryId }),
        )
      } else if (rule.categoryId !== categoryId) {
        this.matchRepo.update({ ...rule, categoryId, updatedAt: new Date() })
      }
    }
  }

  /**
   * Re-importing an invoice replaces its items; categories already chosen are
   * carried over to the lines that are still there. Identical lines repeat on
   * an invoice, so each key holds a queue rather than a single category.
   */
  private keepCategories(
    items: PaymentStatementItem[],
    previousItems: PaymentStatementItem[],
  ): PaymentStatementItem[] {
    const chosen = new Map<string, (string | undefined)[]>()
    for (const previous of previousItems) {
      const stillExists = previous.categoryId && this.categoryRepo.getById(previous.categoryId)
      const queue = chosen.get(itemKey(previous)) ?? []
      queue.push(stillExists ? previous.categoryId : undefined)
      chosen.set(itemKey(previous), queue)
    }
    return items.map((item) => {
      const categoryId = chosen.get(itemKey(item))?.shift()
      return categoryId ? { ...item, categoryId } : item
    })
  }
}
