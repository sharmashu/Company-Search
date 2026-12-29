import type { State } from '../data/types'
import { normalizeName } from './normalize'

/** Two-letter codes as they appear inside a CIN, plus TS, which people also write for Telangana. */
export const STATE_CODES = {
  DL: 'Delhi',
  GJ: 'Gujarat',
  KA: 'Karnataka',
  KL: 'Kerala',
  MH: 'Maharashtra',
  RJ: 'Rajasthan',
  TN: 'Tamil Nadu',
  TG: 'Telangana',
  TS: 'Telangana',
  UP: 'Uttar Pradesh',
  WB: 'West Bengal',
} as const satisfies Record<string, State>

export type StateCode = keyof typeof STATE_CODES

export const isStateCode = (text: string): text is StateCode => Object.hasOwn(STATE_CODES, text)

/** "up" is an everyday word and "ka" starts Kaveriya, so these two need stronger evidence. */
const READS_AS_WORD = new Set<StateCode>(['UP', 'KA'])

/** Words that make a phrase with "up": Start Up, Pop Up, Level Up. */
const BEFORE_UP = new Set(
  'start pop level scale back set line follow round build built grown step speed sign mark buck push pick wake catch check clean close'.split(
    ' ',
  ),
)

interface Token {
  text: string
  code: StateCode | null
  dotted: boolean
}

/** Splits on spaces, commas and brackets only, so "start-up" and "UP-2023" stay whole. */
function readTokens(text: string): Token[] {
  return text
    .split(/[\s,;()[\]]+/)
    .filter(Boolean)
    .map((token) => {
      const letters = /^([a-z])(\.?)([a-z])\.?$/i.exec(token)
      const code = letters ? `${letters[1]}${letters[3]}`.toUpperCase() : ''
      return { text: token, code: isStateCode(code) ? code : null, dotted: letters?.[2] === '.' }
    })
}

/** A word that could belong to a company name: not Pvt/Ltd, not a number, not a piece of a CIN. */
const isCompanyTerm = ({ text }: Token) =>
  /[a-z]{3}/i.test(text) && !/^(ptc|plc|cin)$/i.test(text) && normalizeName(text).core.length > 0

function isClearlyAState(tokens: Token[], at: number, startsName: (typed: string) => boolean): boolean {
  const { text, code, dotted } = tokens[at]!
  const others = tokens.filter((_, i) => i !== at)
  const hasCompanyTerm = others.some(isCompanyTerm)

  // On its own it is a state, unless a company could be meant: "ka" starts Kaveriya.
  if (others.length === 0) return !startsName(code!.toLowerCase())
  // "UP 2023 PTC 100000" is a CIN with gaps, not a place.
  if (!hasCompanyTerm) return false
  if (!READS_AS_WORD.has(code!) && !dotted) return true

  // From here: UP, KA, or initials with dots, as in "T.N. Foods".
  if (code === 'UP' && BEFORE_UP.has(tokens[at - 1]?.text.toLowerCase() ?? '')) return false
  const comesLast = !tokens.slice(at + 1).some((token) => normalizeName(token.text).core.length > 0)
  const standsOutInCapitals = !dotted && text === code && others.some((token) => /[a-z]/.test(token.text))
  return comesLast || standsOutInCapitals
}

interface Options {
  /** True for words found in the register. A real name always wins over a code. */
  isNameWord?: (word: string) => boolean
  /** True when a word in the register starts with these letters. */
  startsName?: (typed: string) => boolean
  /** A code the user asked us to leave as text. */
  literal?: StateCode | null
}

/** Finds one state code that can only mean a state, and returns the text without it. */
export function takeStateCode(
  text: string,
  { isNameWord = () => false, startsName = () => false, literal = null }: Options = {},
): { code: StateCode; rest: string } | null {
  const tokens = readTokens(text)
  // A CIN typed in pieces: "U63241 UP 2023"
  if (tokens.some((token) => /^[lu]\d{5}/i.test(token.text))) return null

  const at = tokens.findIndex(
    ({ code }, i) =>
      code !== null &&
      code !== literal &&
      !isNameWord(code.toLowerCase()) &&
      isClearlyAState(tokens, i, startsName),
  )
  if (at < 0) return null
  const rest = tokens.filter((_, i) => i !== at).map((token) => token.text)
  return { code: tokens[at]!.code!, rest: rest.join(' ') }
}

/** Whether the text still has this code as a word of its own. */
export const mentionsCode = (text: string, code: StateCode) =>
  readTokens(text).some((token) => token.code === code)
