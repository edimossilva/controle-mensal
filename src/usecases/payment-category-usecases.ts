import type { PaymentCategory } from '@/entities'
import { createPaymentCategory, unusedCategoryColor } from '@/entities'
import type {
  PaymentCategoryRepository,
  PaymentTemplateRepository,
  PaymentRepository,
  PaymentStatementRepository,
  CategoryMatchRepository,
} from './ports'

export interface UseCaseResult {
  success: boolean
  error?: string
}

export class PaymentCategoryUseCases {
  constructor(
    private categoryRepo: PaymentCategoryRepository,
    private templateRepo: PaymentTemplateRepository,
    private paymentRepo: PaymentRepository,
    private statementRepo: PaymentStatementRepository,
    private matchRepo: CategoryMatchRepository,
  ) {}

  getAll(): PaymentCategory[] {
    return this.categoryRepo.getAll()
  }

  getById(id: string): PaymentCategory | undefined {
    return this.categoryRepo.getById(id)
  }

  create(name: string, color: string, description?: string): PaymentCategory {
    const category = createPaymentCategory(name, color, description)
    this.categoryRepo.create(category)
    return category
  }

  /** A colour no category uses yet, to suggest for a new one. */
  nextColor(): string {
    return unusedCategoryColor(this.categoryRepo.getAll().map((category) => category.color))
  }

  /**
   * Gives every category its own colour. The oldest category of each colour
   * keeps it; the others get one nobody uses. Returns how many were recoloured.
   */
  makeColorsUnique(): number {
    const oldestFirst = [...this.categoryRepo.getAll()].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    )
    const taken = new Set<string>()
    const repeated: PaymentCategory[] = []
    for (const category of oldestFirst) {
      const color = category.color.toLowerCase()
      if (taken.has(color)) {
        repeated.push(category)
      } else {
        taken.add(color)
      }
    }
    for (const category of repeated) {
      const color = unusedCategoryColor([...taken])
      taken.add(color)
      this.categoryRepo.update({ ...category, color, updatedAt: new Date() })
    }
    return repeated.length
  }

  update(category: PaymentCategory): void {
    category.updatedAt = new Date()
    this.categoryRepo.update(category)
  }

  delete(id: string): UseCaseResult {
    const templates = this.templateRepo.getByCategoryId(id)
    if (templates.length > 0) {
      return {
        success: false,
        error: 'Nao e possivel excluir a categoria pois existem modelos vinculados.',
      }
    }
    const payments = this.paymentRepo.getByCategoryId(id)
    if (payments.length > 0) {
      return {
        success: false,
        error: 'Nao e possivel excluir a categoria pois existem pagamentos vinculados.',
      }
    }
    const usedByStatementItem = this.statementRepo
      .getAll()
      .some((statement) => statement.items.some((item) => item.categoryId === id))
    if (usedByStatementItem) {
      return {
        success: false,
        error: 'Nao e possivel excluir a categoria pois existem lancamentos de fatura vinculados.',
      }
    }
    // Matching rules are preferences derived from the category, so they go with it.
    for (const rule of this.matchRepo.getAll()) {
      if (rule.categoryId === id) this.matchRepo.delete(rule.id)
    }
    this.categoryRepo.delete(id)
    return { success: true }
  }
}
