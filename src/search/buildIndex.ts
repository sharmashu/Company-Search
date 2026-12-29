import Fuse from 'fuse.js/basic'
import type { Company } from '../data/types'
import { cinKey, normalizeName, soundKey, type NormalName } from './normalize'

export interface IndexedCompany {
  company: Company
  name: NormalName
  oldName: NormalName | null
  cinKey: string
}

export interface VocabularyWord {
  word: string
  sound: string
}

export interface SearchIndex {
  entries: IndexedCompany[]
  /** Every distinct word in current and old names (about 40 of them). */
  vocabulary: Fuse<VocabularyWord>
  words: VocabularyWord[]
  /** Every distinct name with its spaces removed. */
  joinedNames: Fuse<string>
  /** First words ("Bluepeak"): the part that identifies a company. */
  leadWords: Set<string>
}

export function buildIndex(companies: Company[]): SearchIndex {
  const entries = companies.map((company) => ({
    company,
    name: normalizeName(company.name),
    oldName: company.oldName ? normalizeName(company.oldName) : null,
    cinKey: cinKey(company.cin),
  }))

  const names = entries.flatMap((entry) => (entry.oldName ? [entry.name, entry.oldName] : [entry.name]))
  const words = [...new Set(names.flatMap((name) => name.words))].map((word) => ({
    word,
    sound: soundKey(word),
  }))

  return {
    entries,
    words,
    // Loose thresholds: Fuse only gathers candidates here, matchWords.ts decides.
    vocabulary: new Fuse(words, { keys: ['word', 'sound'], threshold: 0.5 }),
    joinedNames: new Fuse([...new Set(names.flatMap((name) => [name.coreKey, name.stemKey]))], {
      threshold: 0.4,
    }),
    leadWords: new Set(names.map((name) => name.words[0]!)),
  }
}
