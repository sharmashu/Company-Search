import type { State } from '../data/types'
import { editDistance } from '../lib/distance'
import { cinKey, normalizeWords, toWords, type NormalName } from './normalize'
import { STATE_CODES, takeStateCode, type StateCode } from './stateCodes'

export const MAX_QUERY_LENGTH = 150

type QueryStatus =
  /** Nothing typed, or only spaces and invisible characters. */
  | 'empty'
  /** Something typed, but no Latin letters or digits to search with. */
  | 'unsearchable'
  | 'ok'

export interface ParsedQuery {
  status: QueryStatus
  /** What was typed, without a word that was read as a state code. */
  text: string
  name: NormalName
  /** Set when the text could be all or part of a CIN. */
  cin: string | null
  /** Extra context typed next to a name: "manthan logistics telangana 1997". */
  state: State | null
  /** The two letters that were read as a state, so the reader can be told. */
  stateCode: StateCode | null
  year: string | null
}

export interface ParseOptions {
  /** True for words that appear in company names. They are never read as a state. */
  isNameWord?: (word: string) => boolean
  /** True when a word in some company name starts with these letters. */
  startsName?: (typed: string) => boolean
  /** A state code the user asked to keep as plain text. */
  literal?: StateCode | null
}

/** Correct names and spellings common enough to list. One more slip is allowed from any of them. */
const STATE_WORDS = new Map<string, State>([
  ['delhi', 'Delhi'],
  ['newdelhi', 'Delhi'],
  ['gujarat', 'Gujarat'],
  ['gujrat', 'Gujarat'],
  ['karnataka', 'Karnataka'],
  ['karnatka', 'Karnataka'],
  ['kerala', 'Kerala'],
  ['maharashtra', 'Maharashtra'],
  ['maharastra', 'Maharashtra'],
  ['rajasthan', 'Rajasthan'],
  ['rajsthan', 'Rajasthan'],
  ['tamilnadu', 'Tamil Nadu'],
  ['telangana', 'Telangana'],
  ['telengana', 'Telangana'],
  ['uttarpradesh', 'Uttar Pradesh'],
  ['westbengal', 'West Bengal'],
])

/** "telegana", "kerela": one slip away from a listed spelling, with the first letter right. */
function misspelledState(typed: string): State | undefined {
  for (const [spelling, state] of STATE_WORDS) {
    // A longer word such as "gujarati" is a word of its own, not a slip.
    const isOwnWord = typed.startsWith(spelling)
    if (typed[0] === spelling[0] && !isOwnWord && editDistance(typed, spelling) <= 1) return state
  }
  return undefined
}

function takeState(
  words: string[],
  isNameWord: (word: string) => boolean,
): { state: State | null; rest: string[] } {
  const guess = (group: string[]) =>
    group.every(isNameWord) ? undefined : misspelledState(group.join(''))
  // Every exact spelling is tried before any guess.
  for (const read of [(group: string[]) => STATE_WORDS.get(group.join('')), guess]) {
    for (const width of [2, 1]) {
      for (let i = 0; i + width <= words.length; i++) {
        const state = read(words.slice(i, i + width))
        if (state) return { state, rest: [...words.slice(0, i), ...words.slice(i + width)] }
      }
    }
  }
  return { state: null, rest: words }
}

function readCin(text: string): string | null {
  const key = cinKey(text.replace(/\bCIN\b\s*(no\b\.?|number\b)?\s*[:\-#]?/gi, ' '))
  // A whole CIN pasted inside other text: "Chandika Textiles, U63241UP2023PTC100000"
  const whole = key.match(/[LU]\d{5}[A-Z0-9]{2}\d{4}[A-Z0-9]{3}\d{6}/)
  if (whole) return whole[0]
  if (/^[LU]\d/.test(key) && key.length <= 25) return key
  const digits = key.replace(/\D/g, '').length
  return key.length >= 3 && key.length <= 25 && digits >= 2 ? key : null
}

/** Trims to the length limit. Counts code points so an emoji is never cut in half. */
export function clampQuery(raw: string): { text: string; wasCut: boolean } {
  if (raw.length <= MAX_QUERY_LENGTH) return { text: raw, wasCut: false }
  const points = Array.from(raw.slice(0, MAX_QUERY_LENGTH * 2))
  const text = points.slice(0, MAX_QUERY_LENGTH).join('')
  return { text, wasCut: text.length < raw.length }
}

export function parseQuery(raw: string, options: ParseOptions = {}): ParsedQuery {
  const { text } = clampQuery(raw)
  const words = toWords(text)
  if (words.length === 0) {
    const status = text.replace(/[\s\p{Cf}]/gu, '') === '' ? 'empty' : 'unsearchable'
    return { status, text, name: normalizeWords([]), cin: null, state: null, stateCode: null, year: null }
  }

  // A state written out in full needs no guessing, so codes are only tried without one.
  const spelledOut = takeState(words, options.isNameWord ?? (() => false))
  const code = spelledOut.state ? null : takeStateCode(text, options)
  const state = code ? STATE_CODES[code.code] : spelledOut.state
  const rest = code ? toWords(code.rest) : spelledOut.rest
  const yearWord = rest.length > 1 || state ? rest.find((word) => /^(19|20)\d\d$/.test(word)) : undefined
  return {
    status: 'ok',
    text: code?.rest ?? text,
    name: normalizeWords(yearWord ? rest.filter((word) => word !== yearWord) : rest),
    cin: readCin(text),
    state,
    stateCode: code?.code ?? null,
    year: yearWord ?? null,
  }
}
