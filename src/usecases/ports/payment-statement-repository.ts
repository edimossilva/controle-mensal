import type { PaymentStatement } from '@/entities'
import type { Repository } from './repository'

/** Statements are keyed by the id of the payment they belong to. */
export type PaymentStatementRepository = Repository<PaymentStatement>
