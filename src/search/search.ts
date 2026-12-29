import type { Company } from '../data/types'
import { CIN_LENGTH } from '../lib/cin'
import { editDistance } from '../lib/distance'
import type { IndexedCompany, SearchIndex } from './buildIndex'
import { matchJoinedNames, matchWord, PREFIX_QUALITY, type WordMatches } from './matchWords'
import type { NormalName } from './normalize'
import { parseQuery, type ParsedQuery, type ParseOptions } from './parseQuery'

/**
 * Score bands. A match type always beats the types below it; the small
 * adjustments inside a band never add up to enough to jump to the next one
 * for the same field.
 */
export const BAND = {
  cinExact: 1000,
  nameExact: 900,
  /** Same name apart from "India" or Private/Limited: the usual mix-ups. */
  nameVariant: 800,
  namePrefix: 700,
  cinStart: 690,
  cinPart: 600,
  nameWords: 500,
  fuzzy: 200,
  partial: 100,
} as const

/** Old-name matches sit just under the same kind of match on a current name. */
const OLD_NAME_PENALTY = 45
const CONTEXT_PENALTY = 60

type MatchKind =
  | 'cin-exact'
  | 'cin-part'
  | 'cin-near'
  | 'exact'
  | 'variant'
  | 'prefix'
  | 'words'
  | 'fuzzy'
  | 'partial'
  | 'context'

interface Match {
  kind: MatchKind
  field: 'name' | 'oldName' | 'cin' | 'context'
  score: number
  /** Why this row is here, or null when the row already makes that plain. */
  hint: string | null
  /** The part of the CIN that matched. */
  cinRange: [start: number, end: number] | null
  /** How many of the typed words were found. Only used to compare partial matches. */
  wordsFound: number
}

export interface SearchResult {
  company: Company
  match: Match | null
}

export interface SearchResponse {
  query: ParsedQuery
  results: SearchResult[]
}

interface PreparedQuery {
  parsed: ParsedQuery
  words: { typed: string; matches: WordMatches; optional: boolean }[]
  joined: Map<string, number>
  leadWords: Set<string>
  /** Only look for a mistyped CIN when the typed one fits nothing. */
  guessCin: boolean
}

type NameMatch = Pick<Match, 'kind' | 'score' | 'hint' | 'wordsFound'>

const titleCase = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** A match the user can see for themselves, so it needs no hint. */
const plainMatch = (kind: MatchKind, score: number): NameMatch => ({
  kind,
  score,
  hint: null,
  wordsFound: 0,
})

function matchName(query: PreparedQuery, field: NormalName): NameMatch | null {
  const typed = query.parsed.name
  if (typed.words.length === 0) return null

  // Only "Pvt Ltd" typed: treat it as asking for that kind of company.
  if (typed.core.length === 0) {
    return typed.legalType === field.legalType ? plainMatch('words', BAND.nameWords) : null
  }

  const wrongType = typed.legalType !== null && typed.legalType !== field.legalType
  const typePenalty = wrongType ? 10 : 0

  if (typed.coreKey === field.coreKey && !wrongType) return plainMatch('exact', BAND.nameExact)
  if (typed.stemKey !== '' && typed.stemKey === field.stemKey) {
    const indiaPenalty = typed.hasIndia !== field.hasIndia ? 15 : 0
    return plainMatch('variant', BAND.nameVariant - typePenalty - indiaPenalty)
  }
  // Half-typed names, including "devgiri chemicals pri"
  if (field.fullKey.startsWith(typed.fullKey) || field.coreKey.startsWith(typed.coreKey)) {
    return plainMatch('prefix', BAND.namePrefix - typePenalty)
  }

  let quality = 0
  let required = 0
  let hasLeadWord = false
  const foundWords: string[] = []
  const guesses: string[] = []
  for (const { typed: word, matches, optional } of query.words) {
    if (optional) continue
    required++
    let best: { word: string; quality: number } | null = null
    for (const candidate of field.words) {
      const found = matches.get(candidate)
      if (found && found > (best?.quality ?? 0)) best = { word: candidate, quality: found }
    }
    if (!best) continue
    quality += best.quality
    foundWords.push(word)
    if (query.leadWords.has(best.word)) hasLeadWord = true
    if (best.quality < PREFIX_QUALITY) guesses.push(`“${word}” read as “${titleCase(best.word)}”`)
  }
  const wordsFound = foundWords.length

  // Closer in length wins: "Girnar Foods" before "Girnar Foods India".
  const extraWords = Math.max(0, field.core.length - typed.core.length)
  const closeness = typePenalty / 2 + extraWords * 4

  if (required > 0 && wordsFound === required) {
    const average = quality / required
    if (guesses.length === 0) {
      return plainMatch('words', BAND.nameWords + average * 20 - closeness)
    }
    return {
      kind: 'fuzzy',
      score: BAND.fuzzy + average * 200 - closeness,
      hint: `Similar spelling: ${guesses.join(', ')}`,
      wordsFound,
    }
  }

  const joined = Math.max(query.joined.get(field.coreKey) ?? 0, query.joined.get(field.stemKey) ?? 0)
  if (joined > 0) {
    return {
      kind: 'fuzzy',
      score: BAND.fuzzy + joined * 200 - closeness,
      hint: 'Similar spelling',
      wordsFound,
    }
  }

  // "Foods" alone says little, so a partial match must include the identifying word.
  if (wordsFound > 0 && hasLeadWord) {
    return {
      kind: 'partial',
      score: BAND.partial + (quality / required) * 60 - closeness,
      hint: `Only ${foundWords.map((word) => `“${word}”`).join(' and ')} matched`,
      wordsFound,
    }
  }
  return null
}

function matchCin(query: PreparedQuery, entry: IndexedCompany): Match | null {
  const typed = query.parsed.cin
  if (!typed) return null
  const found = (
    kind: MatchKind,
    score: number,
    cinRange: Match['cinRange'],
    hint: string | null = null,
  ): Match => ({ kind, field: 'cin', score, hint, cinRange, wordsFound: 0 })

  if (typed === entry.cinKey) return found('cin-exact', BAND.cinExact, [0, CIN_LENGTH])

  const start = entry.cinKey.indexOf(typed)
  if (start >= 0) {
    const end = start + typed.length
    const score = start === 0 ? BAND.cinStart : end === CIN_LENGTH ? BAND.cinStart - 5 : BAND.cinPart
    return found('cin-part', score, [start, end])
  }

  if (query.guessCin) {
    const slips = editDistance(typed, entry.cinKey)
    if (slips <= 2) {
      const count = slips === 1 ? '1 character differs' : `${slips} characters differ`
      return found('cin-near', BAND.fuzzy + 190 - slips * 20, null, `${count} from the CIN you typed`)
    }
  }
  return null
}

function matchEntry(query: PreparedQuery, entry: IndexedCompany): Match | null {
  const { company } = entry
  const { state, year, name: typed } = query.parsed
  const options: Match[] = []

  const cin = matchCin(query, entry)
  if (cin) options.push(cin)

  const name = matchName(query, entry.name)
  if (name) options.push({ ...name, field: 'name', cinRange: null })

  const old = entry.oldName && matchName(query, entry.oldName)
  if (old) {
    options.push({
      ...old,
      field: 'oldName',
      score: old.score - OLD_NAME_PENALTY,
      // Always said: nothing else on the row explains an unfamiliar name.
      hint: `Matched old name: ${company.oldName}`,
      cinRange: null,
    })
  }

  // Only a state was typed, perhaps with a year.
  if (options.length === 0 && state && typed.words.length === 0) {
    if (company.state !== state || !company.incorporated.startsWith(year ?? '')) return null
    return { ...plainMatch('context', BAND.nameWords), field: 'context', cinRange: null }
  }

  const best = options.sort((a, b) => b.score - a.score)[0]
  if (!best || best.kind === 'cin-exact') return best ?? null

  if (state && company.state !== state) best.score -= CONTEXT_PENALTY
  if (year && !company.incorporated.startsWith(year)) best.score -= CONTEXT_PENALTY
  return best
}

/** "health care" → "healthcare", when only the joined word is in the register. */
function joinSplitWords(index: SearchIndex, words: string[]): string[] {
  const isKnown = (typed: string) => index.words.some(({ word }) => word === typed)
  return words.reduce<string[]>((joined, word) => {
    const last = joined.at(-1)
    if (last && !isKnown(word) && isKnown(last + word)) joined[joined.length - 1] = last + word
    else joined.push(word)
    return joined
  }, [])
}

/**
 * Ties are common, since 308 of 600 rows share their exact name. Names go
 * A to Z, then active companies come first, then the newest. CIN keeps the order stable.
 */
function compareTies(a: Company, b: Company): number {
  return (
    a.name.localeCompare(b.name, 'en') ||
    Number(b.status === 'Active') - Number(a.status === 'Active') ||
    b.incorporated.localeCompare(a.incorporated) ||
    a.cin.localeCompare(b.cin)
  )
}

export function search(
  index: SearchIndex,
  raw: string,
  { literal = null }: Pick<ParseOptions, 'literal'> = {},
): SearchResponse {
  const parsed = parseQuery(raw, {
    literal,
    isNameWord: (typed) => index.words.some(({ word }) => word === typed),
    startsName: (typed) => index.words.some(({ word }) => word.startsWith(typed)),
  })
  if (parsed.status !== 'ok') {
    const results =
      parsed.status === 'empty'
        ? index.entries.map(({ company }) => ({ company, match: null }))
        : []
    return { query: parsed, results }
  }

  const { cin, name } = parsed
  const core = joinSplitWords(index, name.core)
  const query: PreparedQuery = {
    parsed,
    words: core.map((typed) => ({
      typed,
      matches: matchWord(index, typed),
      // "India" is often added or dropped by mistake, so it never blocks a match.
      optional: typed === 'india' && core.length > 1,
    })),
    joined: new Map(),
    leadWords: index.leadWords,
    guessCin:
      cin !== null &&
      Math.abs(cin.length - CIN_LENGTH) <= 2 &&
      !index.entries.some((entry) => entry.cinKey.includes(cin)),
  }

  const run = () =>
    index.entries.flatMap((entry) => {
      const match = matchEntry(query, entry)
      return match ? [{ company: entry.company, match }] : []
    })
  let matched = run()
  let strong = matched.filter(({ match }) => match.kind !== 'partial')

  // Last resort: compare whole names with the spaces removed ("blue peek infra").
  // Skipped when every word is a real one, or "Kaveriya Trading" would also bring
  // up "Parvatiya Trading", which is only a few letters away.
  const known = query.words.filter(({ matches }) =>
    [...matches.values()].some((quality) => quality >= PREFIX_QUALITY),
  )
  if (strong.length === 0 && known.length < query.words.length) {
    query.joined = matchJoinedNames(index, parsed.name.coreKey)
    // "manthan logistics xy" is a real name plus an extra word, not a misspelling of it.
    query.joined.delete(known.map(({ typed }) => typed).join(''))
    matched = run()
    strong = matched.filter(({ match }) => match.kind !== 'partial')
  }
  // Of the partial matches, keep only those that share the most words.
  const mostWords = Math.max(0, ...matched.map(({ match }) => match.wordsFound))
  const closest =
    strong.length > 0 ? strong : matched.filter(({ match }) => match.wordsFound === mostWords)

  return {
    query: parsed,
    results: closest.sort(
      (a, b) => b.match.score - a.match.score || compareTies(a.company, b.company),
    ),
  }
}
