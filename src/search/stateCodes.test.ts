import { describe, expect, it } from 'vitest'
import { companies, searchIndex } from '../data/companies'
import type { Company } from '../data/types'
import { buildIndex } from './buildIndex'
import { parseQuery } from './parseQuery'
import { search } from './search'
import { STATE_CODES, type StateCode } from './stateCodes'

const read = (query: string) => {
  const { stateCode, state, name } = parseQuery(query)
  return { stateCode, state, words: name.core.join(' ') }
}
const top = (query: string) => search(searchIndex, query).results[0]
const CODES = Object.entries(STATE_CODES) as [StateCode, Company['state']][]

describe('Codes that can only mean a state', () => {
  it.each(CODES)('%s after a company name means %s, in either case', (code, state) => {
    for (const query of [`manthan logistics ${code}`, `manthan logistics ${code.toLowerCase()}`, `Manthan Logistics, ${code}`, `Manthan Logistics (${code})`, `Manthan Logistics Pvt Ltd ${code}`]) {
      expect(read(query), query).toEqual({ stateCode: code, state, words: 'manthan logistics' })
    }
  })

  // TS is the one code people use that this file's CINs don't.
  it.each(CODES.filter(([code]) => code !== 'TS'))('%s agrees with the code inside every CIN from %s', (code, state) => {
    for (const { cin, state: actual } of companies) {
      expect(cin.slice(6, 8) === code, cin).toBe(actual === state)
    }
  })

  it('works before or between the words of a name when the code is not itself a word', () => {
    expect(read('MH manthan logistics').state).toBe('Maharashtra')
    expect(read('manthan mh logistics').state).toBe('Maharashtra')
    expect(read('UP chemicals').state).toBe('Uttar Pradesh') // capitals, next to small letters
  })

  it('works beside a year, and before Pvt Ltd', () => {
    expect(parseQuery('manthan logistics KA 1994')).toMatchObject({ state: 'Karnataka', year: '1994' })
    expect(read('manthan logistics UP pvt ltd').state).toBe('Uttar Pradesh')
  })

  it.each([
    ['UP', 'Uttar Pradesh', 70],
    ['up', 'Uttar Pradesh', 70],
    ['U.P.', 'Uttar Pradesh', 70],
    ['MH', 'Maharashtra', 60],
    ['TG', 'Telangana', 45],
    ['TS', 'Telangana', 45],
  ])('%s alone lists all of %s', (query, state, count) => {
    const { results, query: parsed } = search(searchIndex, query)
    expect(results).toHaveLength(count)
    expect(results.every(({ company }) => company.state === state)).toBe(true)
    expect(parsed.stateCode).toBe(query.toUpperCase().replaceAll('.', ''))
  })

  it('alone, gives way to a company name that starts the same', () => {
    // "ka" is how Kaveriya starts.
    const { results, query } = search(searchIndex, 'KA')
    expect(query.stateCode).toBeNull()
    expect(results[0]?.company.name).toMatch(/^Kaveriya/)

    const index = buildIndex([
      { ...companies[0]!, name: 'Upvan Foods Private Limited', state: 'Kerala' },
      { ...companies[1]!, name: 'Girnar Foods Private Limited', state: 'Uttar Pradesh' },
    ])
    expect(search(index, 'UP').results.map(({ company }) => company.name)).toEqual([
      'Upvan Foods Private Limited',
    ])
  })

  it('alone, can still be searched as text', () => {
    expect(search(searchIndex, 'UP', { literal: 'UP' }).results).toHaveLength(0)
  })

  it('brings the right twin to the top', () => {
    for (const code of ['TG', 'TS', 'KA', 'MH', 'RJ', 'KL'] as const) {
      expect(top(`manthan logistics ${code}`)?.company.state, code).toBe(STATE_CODES[code])
    }
  })
})

describe('Codes that could mean something else', () => {
  it.each([
    'start up foods', 'Start Up', 'START UP FOODS', 'pop up', 'level up traders', 'up foods', 'Start-Up Foods',
    'up-town foods', 'T.N. Foods', 'K.L. Traders', 'MHfoods', 'updown', 'kaveriya', 'made in india', 'in',
    'IN Foods', 'M/s Girnar', 'MH-12', 'MH/12', 'mh gj',
  ])('%j is searched as it was typed', (query) => {
    expect(parseQuery(query).stateCode).toBeNull()
  })

  it('uses only the first code when there are two', () => {
    expect(read('manthan MH GJ')).toEqual({ stateCode: 'MH', state: 'Maharashtra', words: 'manthan gj' })
  })

  it('lets a state written in full win over a code', () => {
    expect(read('manthan kerala MH')).toMatchObject({ stateCode: null, state: 'Kerala' })
  })

  it('never reads a word from a real company name as a code', () => {
    const made = (name: string, state: Company['state'], digits: string): Company => ({
      ...companies[0]!,
      name,
      state,
      cin: `U10000MH2020PTC${digits}`,
    })
    const index = buildIndex([
      made('Level Up Foods Private Limited', 'Kerala', '000001'),
      made('MH Textiles Private Limited', 'Gujarat', '000002'),
    ])
    for (const query of ['level up foods', 'Level UP', 'foods UP', 'MH Textiles', 'textiles MH']) {
      expect(search(index, query).query.stateCode, query).toBeNull()
    }
    expect(search(index, 'MH Textiles').results[0]?.match?.kind).toBe('exact')
  })

  it('leaves the code in the search once the user says so', () => {
    expect(parseQuery('manthan MH', { literal: 'MH' })).toMatchObject({ stateCode: null, state: null })
    expect(parseQuery('manthan MH', { literal: 'GJ' }).stateCode).toBe('MH')
  })
})

describe('Misspelled state names', () => {
  it.each([
    ['telegana', 'Telangana'],
    ['telengana', 'Telangana'],
    ['telangna', 'Telangana'],
    ['Telanganna', 'Telangana'],
    ['kerela', 'Kerala'],
    ['dehli', 'Delhi'],
    ['gujrat', 'Gujarat'],
    ['karnatak', 'Karnataka'],
    ['maharastra', 'Maharashtra'],
    ['rajastan', 'Rajasthan'],
    ['tamil naidu', 'Tamil Nadu'],
    ['uttar pradesh', 'Uttar Pradesh'],
    ['utter pradesh', 'Uttar Pradesh'],
    ['west bangal', 'West Bengal'],
  ])('%s is read as %s, alone and after a name', (typed, state) => {
    const alone = search(searchIndex, typed).results
    expect(alone).toHaveLength(companies.filter((company) => company.state === state).length)
    expect(alone.every(({ company }) => company.state === state)).toBe(true)
    expect(parseQuery(`manthan chemicals ${typed}`)).toMatchObject({
      state,
      name: { coreKey: 'manthanchemicals' },
    })
  })

  it('puts the Telangana twins first for "manthan logistics telegana"', () => {
    const states = search(searchIndex, 'manthan logistics telegana').results.map(({ company }) => company.state)
    expect(states).toHaveLength(7)
    expect(states.slice(0, 2)).toEqual(['Telangana', 'Telangana'])
  })

  it.each(['gujarati foods', 'rajasthani textiles', 'karela foods', 'delhivery', 'tarangana'])(
    'leaves %j alone',
    (query) => {
      expect(parseQuery(query).state).toBeNull()
    },
  )

  it('never takes a word from a real company name for a state', () => {
    const index = buildIndex([{ ...companies[0]!, name: 'Kerela Foods Private Limited', state: 'Gujarat' }])
    const { query, results } = search(index, 'kerela foods')
    expect(query.state).toBeNull()
    expect(results[0]?.match?.kind).toBe('exact')
  })

  it('reads no state into any current or old company name', () => {
    for (const { name, oldName } of companies) {
      for (const text of [name, oldName ?? '']) expect(parseQuery(text).state, text).toBeNull()
    }
  })
})

describe('CINs keep working', () => {
  it.each([
    'U63241UP2023PTC100000',
    'U63241 UP 2023 PTC 100000',
    'u63241 up 2023 ptc 100000',
    'U63241-UP-2023-PTC-100000',
    'Chandika Textiles U63241 UP 2023 PTC 100000',
    'CIN U63241 UP 2023 PTC 100000',
  ])('%j is still an exact CIN', (query) => {
    expect(top(query)?.match?.kind).toBe('cin-exact')
    expect(parseQuery(query).stateCode).toBeNull()
  })

  it.each(['U63241 UP', 'U63241 UP 2023', 'UP 2023', 'UP2023PTC100000', 'UP 2023 PTC 100000'])(
    '%j is still part of a CIN',
    (query) => {
      expect(parseQuery(query).stateCode).toBeNull()
      expect(top(query)?.match?.kind).toBe('cin-part')
      expect(search(searchIndex, query).results.some(({ company }) => company.cin === 'U63241UP2023PTC100000')).toBe(true)
    },
  )

  it('reads no code into any CIN in the file, whole or spaced out', () => {
    for (const { cin } of companies) {
      const spaced = cin.replace(/^(.)(.{5})(..)(....)(...)(.*)$/, '$1$2 $3 $4 $5 $6')
      expect(parseQuery(cin).stateCode, cin).toBeNull()
      expect(parseQuery(spaced).stateCode, spaced).toBeNull()
    }
  })
})

it('reads no code into any current or old company name', () => {
  for (const { name, oldName } of companies) {
    expect(parseQuery(name).stateCode, name).toBeNull()
    if (oldName) expect(parseQuery(oldName).stateCode, oldName).toBeNull()
  }
})
