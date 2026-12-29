import { editDistance, similarity } from '../lib/distance'
import type { SearchIndex, VocabularyWord } from './buildIndex'
import { soundKey } from './normalize'

/**
 * Typed word → the register words it could mean, each with a quality:
 * 1 = exact, 0.95 = start of the word, below 0.95 = a spelling guess.
 */
export type WordMatches = Map<string, number>

export const PREFIX_QUALITY = 0.95
const JOINED_NAME_MIN_SIMILARITY = 0.8

/** How many slips a word of this length may contain. Short words get none. */
const allowedSlips = (length: number) => (length <= 3 ? 0 : length <= 5 ? 1 : length <= 8 ? 2 : 3)

function spellingQuality(typed: string, sound: string, candidate: VocabularyWord): number {
  const allowed = allowedSlips(typed.length)
  if (allowed === 0) return 0

  const { word } = candidate
  let quality = 0
  const wholeSlips = editDistance(typed, word)
  if (wholeSlips <= allowed) quality = 1 - wholeSlips / Math.max(typed.length, word.length)

  // Still typing: "vasundar" against the first letters of a longer word. Four letters
  // are too few to guess from: "tata" would become "tara…", so Tarangini.
  if (typed.length >= 5 && typed.length < word.length) {
    const startSlips = editDistance(typed, word.slice(0, typed.length))
    if (startSlips <= Math.min(allowed, 1)) {
      quality = Math.max(quality, 0.95 - startSlips / typed.length)
    }
  }

  const soundSlips = editDistance(sound, candidate.sound)
  if (soundSlips <= Math.max(0, allowed - 1)) {
    quality = Math.max(quality, 0.94 - soundSlips / Math.max(sound.length, candidate.sound.length))
  }
  return Math.min(quality, 0.94)
}

export function matchWord(index: SearchIndex, typed: string): WordMatches {
  const matches: WordMatches = new Map()
  for (const { word } of index.words) {
    if (word === typed) matches.set(word, 1)
    else if (word.startsWith(typed)) matches.set(word, PREFIX_QUALITY)
  }
  // A correctly spelled word is never "corrected" into something else.
  if (matches.size > 0) return matches

  const sound = soundKey(typed)
  const candidates = new Set([
    ...index.vocabulary.search(typed).map((hit) => hit.item),
    ...index.vocabulary.search(sound).map((hit) => hit.item),
  ])
  const scored = [...candidates]
    .map((candidate) => ({ word: candidate.word, quality: spellingQuality(typed, sound, candidate) }))
    .filter((candidate) => candidate.quality > 0)
  const best = Math.max(0, ...scored.map((candidate) => candidate.quality))
  for (const { word, quality } of scored) {
    if (quality >= best - 0.05) matches.set(word, quality)
  }
  return matches
}

/** Typos and misplaced spaces together: "blue peek infra" → "bluepeakinfra". */
export function matchJoinedNames(index: SearchIndex, joined: string): Map<string, number> {
  const matches = new Map<string, number>()
  if (joined.length < 6 || joined.length > 40) return matches
  for (const { item } of index.joinedNames.search(joined)) {
    const score = similarity(joined, item)
    if (score >= JOINED_NAME_MIN_SIMILARITY) matches.set(item, score)
  }
  return matches
}
