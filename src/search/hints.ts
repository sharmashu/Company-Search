import type { SearchResult } from './search'

/** A match on an old name belongs on its own row. Other hints can be shared. */
const canShare = ({ match }: SearchResult) => match?.field !== 'oldName'

/**
 * When every row would carry the same hint, say it once above the list instead.
 * Returns null when rows differ or need no hint.
 */
export function sharedHint(results: SearchResult[]): string | null {
  const [first, ...rest] = results.filter(canShare)
  const hint = first?.match?.hint ?? null
  return hint && rest.every((result) => result.match?.hint === hint) ? hint : null
}

/** The hint for one row, or null when the row or the line above explains it. */
export function rowHint(result: SearchResult, shared: string | null): string | null {
  const hint = result.match?.hint ?? null
  return hint === shared ? null : hint
}

/** How many of these companies have exactly the name that was typed. */
export const countSameName = (results: SearchResult[]) =>
  results.filter(({ match }) => match?.kind === 'exact' && match.field === 'name').length
