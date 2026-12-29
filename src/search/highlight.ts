/** Character positions in the original text: start included, end not. */
export type MatchRange = [start: number, end: number]

/** The letters and digits of a text, each with its place in the original. */
interface Letters {
  /** Lower case, without accents, punctuation or spaces. */
  text: string
  starts: number[]
  ends: number[]
  /** Where each word begins, as positions in `text`. */
  wordStarts: number[]
}

// A fixed pattern, tested on one character at a time. Nothing typed ever becomes a pattern.
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u

function readLetters(source: string): Letters {
  const letters: Letters = { text: '', starts: [], ends: [], wordStarts: [] }
  let position = 0
  let insideWord = false
  for (const character of source) {
    const end = position + character.length
    // One character can become several ("ﬁ" → "fi"), so each keeps its source position.
    const plain = [...character.normalize('NFKD').toLowerCase()].filter((c) => LETTER_OR_DIGIT.test(c))
    if (plain.length > 0 && !insideWord) letters.wordStarts.push(letters.text.length)
    for (const letter of plain.join('')) {
      letters.text += letter
      letters.starts.push(position)
      letters.ends.push(end)
    }
    insideWord = plain.length > 0
    position = end
  }
  return letters
}

/** Sorts ranges and joins any that overlap or touch. */
export function mergeRanges(ranges: MatchRange[]): MatchRange[] {
  const merged: MatchRange[] = []
  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1)
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  return merged
}

/**
 * Finds the parts of `text` that literally match what was typed.
 *
 * A match starts at the beginning of a word, so "in" marks India but not the middle
 * of Tarangini. Case, accents, spaces and punctuation don't matter: "bluepeakinfra"
 * marks "Bluepeak Infra". Guessed spellings mark nothing, because nothing in the
 * text is what was typed.
 */
export function getMatchRanges(text: string, query: string): MatchRange[] {
  const typed = readLetters(query)
  if (typed.text === '') return []

  const words = typed.wordStarts.map((start, i) => typed.text.slice(start, typed.wordStarts[i + 1]))
  const needles = [
    typed.text, // the whole search, run together
    // One letter says too little beside other words: the "p" in "girnar p ltd".
    ...words.filter((word) => word.length > 1),
  ]

  const target = readLetters(text)
  const ranges = target.wordStarts.flatMap((start) =>
    needles
      .filter((needle) => target.text.startsWith(needle, start))
      .map((needle): MatchRange => [
        target.starts[start]!,
        target.ends[start + needle.length - 1]!,
      ]),
  )
  return mergeRanges(ranges)
}
