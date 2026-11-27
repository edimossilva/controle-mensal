export type CategoryMatchType = 'exact' | 'contains'

/** A rule that gives invoice items a category from their description. */
export interface CategoryMatch {
  id: string
  /** The text to look for, as the user typed it or as it was printed on the invoice. */
  pattern: string
  matchType: CategoryMatchType
  categoryId: string
  createdAt: Date
  updatedAt: Date
}

export interface CategoryMatchInput {
  pattern: string
  matchType: CategoryMatchType
  categoryId: string
}

export function createCategoryMatch(input: CategoryMatchInput): CategoryMatch {
  const now = new Date()
  return {
    id: crypto.randomUUID(),
    pattern: input.pattern.trim(),
    matchType: input.matchType,
    categoryId: input.categoryId,
    createdAt: now,
    updatedAt: now,
  }
}

/**
 * The form in which rules and descriptions are compared: uppercased and with
 * no whitespace. Invoices print the same merchant with uneven spacing
 * ('DL*UBERRIDES', 'DL *UBERRIDES'), and that must not defeat a rule.
 */
export function matchKey(text: string): string {
  return text.replace(/\s+/g, '').toUpperCase()
}

/**
 * Picks the rule for a description. An exact rule always wins; otherwise the
 * 'contains' rule with the longest text does, so 'UBER EATS' beats 'UBER'.
 * Between rules of the same length the most recently changed one wins.
 */
export function findCategoryMatch(
  description: string,
  matches: CategoryMatch[],
): CategoryMatch | undefined {
  const key = matchKey(description)
  let best: CategoryMatch | undefined
  let bestLength = 0
  for (const match of matches) {
    const pattern = matchKey(match.pattern)
    if (pattern === '') continue
    if (match.matchType === 'exact') {
      if (pattern === key) return match
      continue
    }
    if (!key.includes(pattern)) continue
    const newer = best !== undefined && match.updatedAt.getTime() > best.updatedAt.getTime()
    if (pattern.length > bestLength || (pattern.length === bestLength && newer)) {
      best = match
      bestLength = pattern.length
    }
  }
  return best
}
