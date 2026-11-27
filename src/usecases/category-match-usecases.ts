import type { CategoryMatch, CategoryMatchInput } from '@/entities'
import { createCategoryMatch, findCategoryMatch, matchKey } from '@/entities'
import type {
  CategoryMatchRepository,
  PaymentCategoryRepository,
  PaymentStatementRepository,
} from './ports'
import type { UseCaseResult } from './payment-usecases'

export class CategoryMatchUseCases {
  constructor(
    private matchRepo: CategoryMatchRepository,
    private categoryRepo: PaymentCategoryRepository,
    private statementRepo: PaymentStatementRepository,
  ) {}

  getAll(): CategoryMatch[] {
    return this.matchRepo.getAll()
  }

  getById(id: string): CategoryMatch | undefined {
    return this.matchRepo.getById(id)
  }

  create(input: CategoryMatchInput): UseCaseResult {
    const error = this.validate(input)
    if (error) {
      return { success: false, error }
    }
    this.matchRepo.create(createCategoryMatch(input))
    return { success: true }
  }

  update(match: CategoryMatch): UseCaseResult {
    if (!this.matchRepo.getById(match.id)) {
      return { success: false, error: 'Regra nao encontrada.' }
    }
    const error = this.validate(match, match.id)
    if (error) {
      return { success: false, error }
    }
    this.matchRepo.update({ ...match, pattern: match.pattern.trim(), updatedAt: new Date() })
    return { success: true }
  }

  delete(id: string): UseCaseResult {
    if (!this.matchRepo.getById(id)) {
      return { success: false, error: 'Regra nao encontrada.' }
    }
    this.matchRepo.delete(id)
    return { success: true }
  }

  /**
   * Runs the rules over the invoices already imported. Only items still on
   * their payment's category are filled in; a category chosen by hand stays.
   * Returns how many items were categorised.
   */
  applyToImportedStatements(): number {
    const matches = this.matchRepo.getAll()
    let changed = 0
    for (const statement of this.statementRepo.getAll()) {
      let changedHere = 0
      const items = statement.items.map((item) => {
        if (item.categoryId) return item
        const match = findCategoryMatch(item.description, matches)
        if (!match) return item
        changedHere++
        return { ...item, categoryId: match.categoryId }
      })
      if (changedHere > 0) {
        this.statementRepo.update({ ...statement, items, updatedAt: new Date() })
        changed += changedHere
      }
    }
    return changed
  }

  /**
   * Runs the rules again over one payment's invoice. Every item that matches a
   * rule takes that rule's category, even if it had another one; items no rule
   * matches are left as they are.
   */
  reapplyToStatement(paymentId: string): UseCaseResult & { changed?: number } {
    const statement = this.statementRepo.getById(paymentId)
    if (!statement) {
      return { success: false, error: 'Fatura nao encontrada.' }
    }
    const matches = this.matchRepo.getAll()
    let changed = 0
    const items = statement.items.map((item) => {
      const match = findCategoryMatch(item.description, matches)
      if (!match || match.categoryId === item.categoryId) return item
      changed++
      return { ...item, categoryId: match.categoryId }
    })
    if (changed > 0) {
      this.statementRepo.update({ ...statement, items, updatedAt: new Date() })
    }
    return { success: true, changed }
  }

  private validate(input: CategoryMatchInput, ownId?: string): string | null {
    const key = matchKey(input.pattern)
    if (key === '') {
      return 'Informe o texto da regra.'
    }
    if (!this.categoryRepo.getById(input.categoryId)) {
      return 'Categoria nao encontrada.'
    }
    const duplicate = this.matchRepo
      .getAll()
      .some(
        (other) =>
          other.id !== ownId &&
          other.matchType === input.matchType &&
          matchKey(other.pattern) === key,
      )
    return duplicate ? 'Ja existe uma regra para este texto.' : null
  }
}
