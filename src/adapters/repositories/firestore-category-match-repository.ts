import { Timestamp, type DocumentData, type Firestore } from 'firebase/firestore'
import type { CategoryMatch, CategoryMatchType } from '@/entities'
import type { CategoryMatchRepository } from '@/usecases/ports'
import { FirestoreRepository } from './firestore-repository'

function serialize(match: CategoryMatch): DocumentData {
  return {
    id: match.id,
    pattern: match.pattern,
    matchType: match.matchType,
    categoryId: match.categoryId,
    createdAt: Timestamp.fromDate(match.createdAt),
    updatedAt: Timestamp.fromDate(match.updatedAt),
  }
}

function deserialize(data: DocumentData): CategoryMatch {
  return {
    id: data.id as string,
    pattern: data.pattern as string,
    matchType: data.matchType as CategoryMatchType,
    categoryId: data.categoryId as string,
    createdAt: (data.createdAt as Timestamp).toDate(),
    updatedAt: (data.updatedAt as Timestamp).toDate(),
  }
}

export class FirestoreCategoryMatchRepository
  extends FirestoreRepository<CategoryMatch>
  implements CategoryMatchRepository
{
  constructor(db: Firestore, userId: string) {
    super(db, userId, 'categoryMatches', serialize, deserialize)
  }
}
