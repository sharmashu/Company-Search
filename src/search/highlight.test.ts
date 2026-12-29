import { describe, expect, it } from 'vitest'
import { companies } from '../data/companies'
import { getMatchRanges, mergeRanges } from './highlight'

const NAME = 'Bluepeak Infra India Private Limited'
/** The marked pieces of text, which are easier to read than positions. */
const marked = (text: string, query: string) =>
  getMatchRanges(text, query).map(([start, end]) => text.slice(start, end))

describe('getMatchRanges', () => {
  it('marks an exact name as one range', () => {
    expect(getMatchRanges(NAME, NAME)).toEqual([[0, NAME.length]])
    expect(getMatchRanges(NAME, 'bluepeak infra')).toEqual([[0, 14]])
  })

  it('marks a prefix, whatever the case', () => {
    expect(getMatchRanges(NAME, 'blue')).toEqual([[0, 4]])
    expect(getMatchRanges(NAME, 'BLUEPEAK INF')).toEqual([[0, 12]])
    expect(getMatchRanges(NAME, 'b')).toEqual([[0, 1]])
  })

  it('marks each word of a multi-word search, in any order', () => {
    expect(getMatchRanges(NAME, 'infra bluepeak')).toEqual([[0, 8], [9, 14]])
    expect(marked(NAME, 'limited blue')).toEqual(['Blue', 'Limited'])
  })

  it('marks every place a word appears', () => {
    expect(marked('Agro Foods Agro', 'agro')).toEqual(['Agro', 'Agro'])
  })

  it('marks only from the start of a word', () => {
    expect(marked('Tarangini Trading India', 'in')).toEqual(['In'])
    expect(marked(NAME, 'peak')).toEqual([])
  })

  it('sees through missing or extra spaces', () => {
    expect(marked(NAME, 'bluepeakinfra')).toEqual(['Bluepeak Infra'])
    expect(marked(NAME, 'blue peak')).toEqual(['Bluepeak'])
    expect(marked(NAME, '  bluepeak   infra  ')).toEqual(['Bluepeak Infra'])
  })

  it('joins overlapping matches into one', () => {
    // "infra", "in" and the two run together all match around the same place.
    expect(getMatchRanges(NAME, 'infra in')).toEqual([[9, 17]])
    expect(getMatchRanges(NAME, 'blue bluepeak')).toEqual([[0, 8]])
  })

  it.each(['', ' ', '\n\t', '...', '()', '+', '[', '\\', '🏭'])('marks nothing for %j', (query) => {
    expect(getMatchRanges(NAME, query)).toEqual([])
  })

  it.each([
    ['girnar infra (india)', 'Girnar Infra (India) Limited', ['Girnar Infra (India']],
    ['(India', 'Girnar Infra (India) Limited', ['India']],
    ['a.b', 'A.B. Foods', ['A.B']],
    ['c++', 'C++ Software', ['C']],
    ['foods [', 'A.B. Foods', ['Foods']],
    ['.*', 'Girnar', []],
    ['g.*r', 'Girnar', []],
    ['girnar$|^', 'Girnar', ['Girnar']],
    ['$&', 'A $& B', []],
  ])('treats special characters in %j as text, not as a pattern', (query, text, expected) => {
    expect(marked(text, query)).toEqual(expected)
  })

  it('marks nothing for a misspelling, and only the correct words beside one', () => {
    expect(marked('Vasundhra Chemicals', 'vasundhara')).toEqual([])
    expect(marked('Quillon Agro', 'qiullon argo')).toEqual([])
    expect(marked('Vasundhra Chemicals', 'vasundhara chemicals')).toEqual(['Chemicals'])
  })

  it('ignores a stray letter beside other words', () => {
    expect(marked('Girnar Infra Private Limited', 'girnar p ltd')).toEqual(['Girnar'])
  })

  it('keeps positions right around accents, ligatures and emoji', () => {
    expect(marked('🏭 Café Foods', 'cafe')).toEqual(['Café'])
    expect(marked('🏭 Café Foods', 'foods')).toEqual(['Foods'])
    expect(marked('İstanbul Foods', 'foods')).toEqual(['Foods'])
    expect(marked('ﬁeld Foods', 'field foods')).toEqual(['ﬁeld Foods'])
  })

  it('stays quick on hostile input', () => {
    const started = performance.now()
    getMatchRanges('a'.repeat(5000), '('.repeat(5000) + 'a+'.repeat(2500))
    getMatchRanges('a '.repeat(2000), 'a '.repeat(2000))
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('gives ordered, separate, in-bounds ranges for every name in the file', () => {
    const queries = ['a', 'in', 'infra', 'india private', 'limited foods agro', 'devgiri chemicals', 'pvt ltd']
    for (const { name } of companies) {
      expect(getMatchRanges(name, name)).toEqual([[0, name.length]])
      for (const query of queries) {
        let previousEnd = -1
        for (const [start, end] of getMatchRanges(name, query)) {
          expect(start).toBeGreaterThan(previousEnd)
          expect(end).toBeGreaterThan(start)
          expect(end).toBeLessThanOrEqual(name.length)
          previousEnd = end
        }
      }
    }
  })
})

describe('mergeRanges', () => {
  it.each([
    ['overlapping', [[0, 5], [3, 8]], [[0, 8]]],
    ['touching', [[0, 5], [5, 8]], [[0, 8]]],
    ['one inside another', [[0, 9], [2, 4]], [[0, 9]]],
    ['identical', [[1, 3], [1, 3]], [[1, 3]]],
    ['separate', [[0, 2], [3, 5]], [[0, 2], [3, 5]]],
    ['out of order', [[6, 8], [0, 2], [1, 4]], [[0, 4], [6, 8]]],
    ['none', [], []],
  ] as [string, [number, number][], [number, number][]][])('%s', (_, ranges, expected) => {
    expect(mergeRanges(ranges)).toEqual(expected)
  })

  it('leaves its input alone', () => {
    const ranges: [number, number][] = [[3, 5], [0, 4]]
    mergeRanges(ranges)
    expect(ranges).toEqual([[3, 5], [0, 4]])
  })
})
