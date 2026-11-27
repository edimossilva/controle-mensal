import type { Firestore } from 'firebase/firestore'
import type {
  OwnerRepository,
  PaymentCategoryRepository,
  PaymentTemplateRepository,
  PaymentRepository,
  PaymentBatchRepository,
  PaymentStatementRepository,
  CategoryMatchRepository,
} from '@/usecases/ports'
import { FirestoreOwnerRepository } from './firestore-owner-repository'
import { FirestorePaymentCategoryRepository } from './firestore-payment-category-repository'
import { FirestorePaymentTemplateRepository } from './firestore-payment-template-repository'
import { FirestorePaymentRepository } from './firestore-payment-repository'
import { FirestorePaymentBatchRepository } from './firestore-payment-batch-repository'
import { FirestorePaymentStatementRepository } from './firestore-payment-statement-repository'
import { FirestoreCategoryMatchRepository } from './firestore-category-match-repository'

let ownerRepo: FirestoreOwnerRepository | null = null
let paymentCategoryRepo: FirestorePaymentCategoryRepository | null = null
let paymentTemplateRepo: FirestorePaymentTemplateRepository | null = null
let paymentRepo: FirestorePaymentRepository | null = null
let paymentBatchRepo: FirestorePaymentBatchRepository | null = null
let paymentStatementRepo: FirestorePaymentStatementRepository | null = null
let categoryMatchRepo: FirestoreCategoryMatchRepository | null = null

export async function initializeRepositories(db: Firestore, userId: string): Promise<void> {
  ownerRepo = new FirestoreOwnerRepository(db, userId)
  paymentCategoryRepo = new FirestorePaymentCategoryRepository(db, userId)
  paymentTemplateRepo = new FirestorePaymentTemplateRepository(db, userId)
  paymentRepo = new FirestorePaymentRepository(db, userId)
  paymentBatchRepo = new FirestorePaymentBatchRepository(db, userId)
  paymentStatementRepo = new FirestorePaymentStatementRepository(db, userId)
  categoryMatchRepo = new FirestoreCategoryMatchRepository(db, userId)

  await Promise.all([
    ownerRepo.initialize(),
    paymentCategoryRepo.initialize(),
    paymentTemplateRepo.initialize(),
    paymentRepo.initialize(),
    paymentBatchRepo.initialize(),
    paymentStatementRepo.initialize(),
    categoryMatchRepo.initialize(),
  ])
}

export function clearRepositories(): void {
  ownerRepo = null
  paymentCategoryRepo = null
  paymentTemplateRepo = null
  paymentRepo = null
  paymentBatchRepo = null
  paymentStatementRepo = null
  categoryMatchRepo = null
}

function assertRepo<T>(repo: T | null, name: string): T {
  if (!repo) {
    throw new Error(`${name} not initialized. Call initializeRepositories() first.`)
  }
  return repo
}

export function getOwnerRepository(): OwnerRepository {
  return assertRepo(ownerRepo, 'OwnerRepository')
}

export function getPaymentCategoryRepository(): PaymentCategoryRepository {
  return assertRepo(paymentCategoryRepo, 'PaymentCategoryRepository')
}

export function getPaymentTemplateRepository(): PaymentTemplateRepository {
  return assertRepo(paymentTemplateRepo, 'PaymentTemplateRepository')
}

export function getPaymentRepository(): PaymentRepository {
  return assertRepo(paymentRepo, 'PaymentRepository')
}

export function getPaymentBatchRepository(): PaymentBatchRepository {
  return assertRepo(paymentBatchRepo, 'PaymentBatchRepository')
}

export function getPaymentStatementRepository(): PaymentStatementRepository {
  return assertRepo(paymentStatementRepo, 'PaymentStatementRepository')
}

export function getCategoryMatchRepository(): CategoryMatchRepository {
  return assertRepo(categoryMatchRepo, 'CategoryMatchRepository')
}
