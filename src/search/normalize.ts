/** Cleaning up what people type, and what the register stores, into one shape. */

type LegalType = 'private' | 'public'

export interface NormalName {
  /** Every word, abbreviations expanded: [devgiri, chemicals, private, limited] */
  words: string[]
  /** Without Private/Limited: [devgiri, chemicals, india] */
  core: string[]
  /** Without Private/Limited/India: [devgiri, chemicals] */
  stem: string[]
  /** Joined forms, so "blue peak infra" equals "Bluepeak Infra". */
  coreKey: string
  stemKey: string
  fullKey: string
  hasIndia: boolean
  legalType: LegalType | null
}

// Maps, not objects: typing "constructor" must not find Object.prototype.constructor.
const EXPANSIONS = new Map<string, string[]>([
  ['pvt', ['private']],
  ['prvt', ['private']],
  ['ltd', ['limited']],
  ['ltda', ['limited']],
  ['lmtd', ['limited']],
  ['pvtltd', ['private', 'limited']],
  ['pltd', ['private', 'limited']],
  ['privatelimited', ['private', 'limited']],
  ['infrastructure', ['infra']],
  ['infrastructures', ['infra']],
])

/** "girnarinfrapvtltd": the suffix run into the name. */
const GLUED_SUFFIX = /^(.{3,}?)(private|pvt)?(limited|ltd)$/

const FILLER = new Set(['and', 'the', 'of', 'co', 'company'])

/** Lower-case Latin words only: accents dropped, punctuation turned into gaps. */
export function toWords(text: string): string[] {
  const cleaned = text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/^\s*m\s*\/\s*s\b\.?/, ' ') // "M/s Bluepeak Infra"
    .replace(/\b(?:[a-z]\.){2,}/g, (dotted) => `${dotted.replaceAll('.', '')} `) // "P.V.T."
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  if (!cleaned) return []

  const words = cleaned.split(' ').flatMap((word) => {
    const known = EXPANSIONS.get(word)
    if (known) return known
    const glued = word.match(GLUED_SUFFIX)
    return glued ? [glued[1]!, ...(glued[2] ? ['private'] : []), 'limited'] : [word]
  })
  // Halfway through typing "Pvt" or "Ltd"
  const last = words.length - 1
  if (words[last] === 'pv') words[last] = 'private'
  if (words[last] === 'lt') words[last] = 'limited'

  // "(P) Ltd" and "P Ltd"
  const expanded = words.map((word, i) =>
    word === 'p' && words[i + 1] === 'limited' ? 'private' : word,
  )
  const meaningful = expanded.filter((word) => !FILLER.has(word))
  return meaningful.length > 0 ? meaningful : expanded
}

export function normalizeWords(words: string[]): NormalName {
  const core = words.filter((word) => word !== 'private' && word !== 'limited')
  const stem = core.filter((word) => word !== 'india')
  return {
    words,
    core,
    stem,
    coreKey: core.join(''),
    stemKey: stem.join(''),
    fullKey: words.join(''),
    hasIndia: stem.length !== core.length,
    legalType: words.includes('private') ? 'private' : words.includes('limited') ? 'public' : null,
  }
}

export const normalizeName = (name: string) => normalizeWords(toWords(name))

/**
 * Rough "how it sounds" key for Indian names spelled several ways in English:
 * Wasundhara/Vasundhra, Zefirus/Zephyrus, Arohan/Aarohan, Udhayan/Udayan.
 */
export function soundKey(word: string): string {
  return word
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/([bdgkst])h/g, '$1')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/w/g, 'v')
    .replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1')
}

/** CIN text with separators removed, and the look-alikes O/0 and I/1 merged. */
export const cinKey = (text: string) =>
  text
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/O/g, '0')
    .replace(/I/g, '1')
