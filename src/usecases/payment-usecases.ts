import type { Payment, CreatePaymentInput } from '@/entities'
import { createPayment } from '@/entities'
import type {
  PaymentRepository,
  PaymentTemplateRepository,
  OwnerRepository,
  PaymentCategoryRepository,
  PaymentStatementRepository,
} from './ports'
import { validatePositiveAmount, validatePositiveInteger } from './validation'

export interface UseCaseResult {
  success: boolean
  error?: string
}

export class PaymentUseCases {
  constructor(
    private paymentRepo: PaymentRepository,
    private templateRepo: PaymentTemplateRepository,
    private ownerRepo: OwnerRepository,
    private categoryRepo: PaymentCategoryRepository,
    private statementRepo: PaymentStatementRepository,
  ) {}

  getAll(): Payment[] {
    return this.paymentRepo.getAll()
  }

  getById(id: string): Payment | undefined {
    return this.paymentRepo.getById(id)
  }

  create(input: CreatePaymentInput): UseCaseResult & { payment?: Payment } {
    const valueError = validatePositiveAmount(input.value)
    if (valueError) {
      return { success: false, error: valueError }
    }
    const quantityError = validatePositiveInteger(input.quantity ?? 1)
    if (quantityError) {
      return { success: false, error: quantityError }
    }
    if (input.templateId) {
      const template = this.templateRepo.getById(input.templateId)
      if (!template) {
        return { success: false, error: 'Modelo nao encontrado.' }
      }
    }
    const owner = this.ownerRepo.getById(input.ownerId)
    if (!owner) {
      return { success: false, error: 'Titular nao encontrado.' }
    }
    const category = this.categoryRepo.getById(input.categoryId)
    if (!category) {
      return { success: false, error: 'Categoria nao encontrada.' }
    }
    const payment = createPayment(input)
    this.paymentRepo.create(payment)
    return { success: true, payment }
  }

  update(updated: Payment): UseCaseResult {
    const valueError = validatePositiveAmount(updated.value)
    if (valueError) {
      return { success: false, error: valueError }
    }
    const quantityError = validatePositiveInteger(updated.quantity)
    if (quantityError) {
      return { success: false, error: quantityError }
    }
    const existing = this.paymentRepo.getById(updated.id)
    if (!existing) {
      return { success: false, error: 'Pagamento nao encontrado.' }
    }
    const category = this.categoryRepo.getById(updated.categoryId)
    if (!category) {
      return { success: false, error: 'Categoria nao encontrada.' }
    }
    updated.updatedAt = new Date()
    this.paymentRepo.update(updated)
    return { success: true }
  }

  delete(id: string): UseCaseResult {
    const payment = this.paymentRepo.getById(id)
    if (!payment) {
      return { success: false, error: 'Pagamento nao encontrado.' }
    }
    // The imported invoice items only make sense alongside their payment.
    if (this.statementRepo.getById(id)) {
      this.statementRepo.delete(id)
    }
    this.paymentRepo.delete(id)
    return { success: true }
  }

  generateFromTemplates(
    year: number,
    month: number,
  ): UseCaseResult & { created: number; skipped: number } {
    const allTemplates = this.templateRepo.getAll()
    if (allTemplates.length === 0) {
      return { success: false, error: 'Nenhum modelo cadastrado.', created: 0, skipped: 0 }
    }

    // Inactive models are kept for history but never generate new payments.
    const templates = allTemplates.filter((t) => t.active)
    if (templates.length === 0) {
      return { success: false, error: 'Nenhum modelo ativo cadastrado.', created: 0, skipped: 0 }
    }

    const allPayments = this.paymentRepo.getAll()
    let created = 0
    let skipped = 0

    for (const template of templates) {
      if (this.hasPaymentForMonth(allPayments, template.id, year, month)) {
        skipped++
        continue
      }
      // This path bypasses create(), so it needs its own guard.
      if (validatePositiveAmount(template.value) || validatePositiveInteger(template.quantity)) {
        skipped++
        continue
      }

      const paymentDate = this.buildPaymentDate(year, month, template.dueDateDay)
      const payment = createPayment({
        templateId: template.id,
        paymentDate,
        dueDateDay: template.dueDateDay,
        availableDate: template.availableDateDay
          ? this.dateInMonth(year, month, template.availableDateDay)
          : undefined,
        value: template.value,
        quantity: template.quantity,
        status: 'pending',
        ownerId: template.ownerId,
        categoryId: template.categoryId,
      })
      this.paymentRepo.create(payment)
      created++
    }

    return { success: true, created, skipped }
  }

  private hasPaymentForMonth(
    payments: Payment[],
    templateId: string,
    year: number,
    month: number,
  ): boolean {
    return payments.some(
      (p) =>
        p.templateId === templateId &&
        p.paymentDate.getFullYear() === year &&
        p.paymentDate.getMonth() === month,
    )
  }

  private buildPaymentDate(year: number, month: number, dueDateDay?: number): Date {
    if (!dueDateDay) return new Date(year, month, 1)
    return this.dateInMonth(year, month, dueDateDay)
  }

  /** Clamps the day to the month's length, so a 31 lands on the last day of shorter months. */
  private dateInMonth(year: number, month: number, day: number): Date {
    const lastDay = new Date(year, month + 1, 0).getDate()
    return new Date(year, month, Math.min(day, lastDay))
  }
}
