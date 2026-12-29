import { describe, expect, it } from 'vitest'
import { byCin, companies, searchIndex } from '../data/companies'
import type { Company } from '../data/types'
import { countSameName, rowHint, sharedHint } from './hints'
import { normalizeName } from './normalize'
import { MAX_QUERY_LENGTH } from './parseQuery'
import { BAND, search } from './search'
import { findSimilar } from './similar'

const find = (query: string) => search(searchIndex, query)
const top = (query: string) => find(query).results[0]
const cins = (query: string) => find(query).results.map(({ company }) => company.cin)
/** The part that identifies a company: no Private/Limited/India, no spaces. */
const stem = (name: string) => normalizeName(name).stemKey
const stems = ({ name, oldName }: Company) => [name, oldName ?? ''].map(stem)

const uniqueNames = [...new Set(companies.map((company) => company.name))]
const withOldName = companies.filter((company) => company.oldName !== null)

/** Checks every item and reports all failures at once, not only the first. */
function expectAll<T>(items: T[], check: (item: T) => boolean, show: (item: T) => string) {
  const failures = items.filter((item) => !check(item))
  const sample = failures.slice(0, 8).map(show)
  expect(sample, `${failures.length} of ${items.length} failed`).toEqual([])
}

describe('2. Ranking', () => {
  it('ranks each kind of match in the promised order', () => {
    const score = (query: string) => top(query)!.match!.score
    const scores = [
      score('U63241UP2023PTC100000'), // exact CIN
      score('bluepeak infra'), // exact name
      score('girnar chemicals india ltd'), // same name apart from India or Pvt/Ltd
      score('bluepeak'), // start of a name
      score('100274'), // part of a CIN
      score('infra bluepeak'), // all words, any order
      score('bluepeek infra'), // fuzzy
      score('bluepeak pharma'), // partial
    ]
    expect(scores).toEqual([...scores].sort((a, b) => b - a))
    expect(new Set(scores).size).toBe(scores.length)
  })

  it('puts every one of the 424 names first for itself, as an exact match', () => {
    expectAll(
      uniqueNames,
      (name) => {
        const first = top(name)
        return first?.match?.kind === 'exact' && stem(first.company.name) === stem(name)
      },
      (name) => `${name} → ${top(name)?.company.name} (${top(name)?.match?.kind})`,
    )
  })

  it('never lists an unrelated company under a correctly typed name', () => {
    expectAll(
      uniqueNames,
      (name) => find(name).results.every(({ company }) => stems(company).includes(stem(name))),
      (name) => name,
    )
  })

  it('finds every company by its exact CIN, first and alone', () => {
    expectAll(
      companies,
      ({ cin }) => {
        const { results } = find(cin)
        return results.length === 1 && results[0]!.company.cin === cin
      },
      ({ cin }) => `${cin} → ${cins(cin).join(' ')}`,
    )
  })

  it('finds every company by the last six digits of its CIN', () => {
    expectAll(
      companies,
      ({ cin }) => cins(cin.slice(-6))[0] === cin,
      ({ cin }) => cin,
    )
  })

  it('scores exact, prefix and CIN matches above every fuzzy score', () => {
    const highestFuzzy = BAND.fuzzy + 200
    for (const query of ['Girnar Infra Pvt Ltd', 'girnar', 'U63241UP2023PTC100000', 'U63241', '100274']) {
      expect(top(query)!.match!.score, query).toBeGreaterThan(highestFuzzy)
    }
  })

  it('keeps the company in view while its name is being typed', () => {
    const steps = companies.flatMap(({ cin, name }) =>
      Array.from({ length: name.length }, (_, i) => ({ cin, typed: name.slice(0, i + 1).trim() })),
    )
    const cache = new Map<string, Set<string>>()
    const seen = (typed: string) => {
      if (!cache.has(typed)) cache.set(typed, new Set(cins(typed)))
      return cache.get(typed)!
    }
    expectAll(
      steps,
      ({ cin, typed }) => seen(typed).has(cin),
      ({ typed }) => typed,
    )
  })

  it('does not widen the list to partial matches halfway through "Pvt Ltd"', () => {
    for (const typed of ['devgiri chemicals p', 'devgiri chemicals pv', 'devgiri chemicals pvt l', 'devgiri chemicals pvt lt']) {
      expect(['partial', 'fuzzy']).not.toContain(top(typed)?.match?.kind)
    }
  })

  it('keeps the company in view while its CIN is being typed', () => {
    const everyFifth = companies.filter((_, i) => i % 5 === 0)
    const steps = everyFifth.flatMap(({ cin }) =>
      Array.from({ length: 20 }, (_, i) => ({ cin, typed: cin.slice(0, i + 2) })),
    )
    expectAll(
      steps,
      ({ cin, typed }) => cins(typed).includes(cin),
      ({ typed }) => typed,
    )
  })
})

describe('3. Typos, abbreviations, spacing and punctuation', () => {
  it.each([
    'Girnar Infra Private Limited',
    'girnar infra pvt ltd',
    'GIRNAR INFRA PVT. LTD.',
    'Girnar Infra Pvt.Ltd.',
    'Girnar Infra (P) Ltd',
    'M/s. Girnar Infra P.V.T. Ltd',
    'M/S GIRNAR INFRA PVT LTD',
    '  girnar   infra  ',
    'girnar-infra',
    'girnar_infra, pvt. ltd',
    'girnarinfra',
    'gir nar infra',
    'girnarinfrapvtltd',
    'GirnarInfraPrivateLimited',
    'Girnar Infrastructure Private Limited',
    '"Girnar Infra Private Limited"',
  ])('%j is an exact match', (query) => {
    expect(top(query)?.company.name).toBe('Girnar Infra Private Limited')
    expect(top(query)?.match?.kind).toBe('exact')
  })

  it('treats every spelling of the suffix alike, for every name', () => {
    const rewrites = [
      (name: string) => name.replace('Private Limited', 'Pvt Ltd').replace('Limited', 'Ltd'),
      (name: string) => name.replace('Private Limited', 'Pvt. Ltd.').replace('Limited', 'Ltd.'),
      (name: string) => name.replace('Private Limited', '(P) Ltd'),
      (name: string) => name.replace(/[()]/g, '').toUpperCase(),
      (name: string) => name.replace(/ /g, '   '),
      (name: string) => name.replace(/[ ()]/g, ''),
    ]
    expectAll(
      uniqueNames.flatMap((name) => rewrites.map((rewrite) => ({ name, typed: rewrite(name) }))),
      ({ name, typed }) => {
        const first = top(typed)
        return first?.match?.kind === 'exact' && stem(first.company.name) === stem(name)
      },
      ({ typed }) => `${typed} → ${top(typed)?.company.name} (${top(typed)?.match?.kind})`,
    )
  })

  it.each([
    ['vasundhara chemicals', 'Vasundhra Chemicals'],
    ['wasundara steel', 'Vasundhra Steels'],
    ['Chandrika textiles', 'Chandika Textiles'],
    ['zefirus foods', 'Zephyrus Foods'],
    ['qiullon agro', 'Quillon Agro'],
    ['manthn logstics', 'Manthan Logistics'],
    ['blue peek infra', 'Bluepeak Infra'],
    ['bluepeekinfra pvt ltd', 'Bluepeak Infra'],
    ['girnar infra privat limted', 'Girnar Infra'],
  ])('%s finds %s', (query, expected) => {
    expect(top(query)?.company.name).toContain(expected)
    expect(top(query)?.match?.kind).toBe('fuzzy')
  })

  type Slip = [kind: string, make: (word: string, at: number) => string]
  const SLIPS: Slip[] = [
    ['a missing letter', (word, at) => word.slice(0, at) + word.slice(at + 1)],
    ['a doubled letter', (word, at) => word.slice(0, at) + word.charAt(at) + word.slice(at)],
    ['swapped letters', (word, at) => word.slice(0, at) + word.charAt(at + 1) + word.charAt(at) + word.slice(at + 2)],
    ['a wrong letter', (word, at) => `${word.slice(0, at)}x${word.slice(at + 1)}`],
  ]

  /** Puts one slip at every position of both identifying words. */
  const misspell = (name: string, make: Slip[1]) => {
    const [first = '', second = ''] = normalizeName(name).stem
    const slip = (word: string) =>
      Array.from({ length: word.length - 1 }, (_, i) => make(word, i)).filter((typo) => typo !== word)
    return [...slip(first).map((typo) => `${typo} ${second}`), ...slip(second).map((typo) => `${first} ${typo}`)]
  }
  /** A few names that between them use every word there is, to keep the run short. */
  const covering = (names: string[]) => {
    const seen = new Set<string>()
    return names.filter((name) => {
      const fresh = normalizeName(name).stem.filter((word) => !seen.has(word))
      fresh.forEach((word) => seen.add(word))
      return fresh.length > 0
    })
  }
  const currentNames = covering(uniqueNames)
  const oldNames = covering(withOldName.map((company) => company.oldName!))

  it.each(SLIPS)('survives %s anywhere in either word of a current name', (_, make) => {
    expectAll(
      currentNames.flatMap((name) => misspell(name, make).map((typed) => ({ name, typed }))),
      ({ name, typed }) => !!top(typed) && stems(top(typed)!.company).includes(stem(name)),
      ({ name, typed }) => `${typed} (${name}) → ${top(typed)?.company.name}`,
    )
  })

  it.each(SLIPS)('survives %s anywhere in either word of an old name', (_, make) => {
    expectAll(
      oldNames.flatMap((name) => misspell(name, make).map((typed) => ({ name, typed }))),
      ({ name, typed }) =>
        find(typed).results.some(({ company }) => company.oldName && stem(company.oldName) === stem(name)),
      ({ name, typed }) => `${typed} (${name}) → ${top(typed)?.company.name}`,
    )
  })

  it('reads one word typed as two', () => {
    expect(new Set(cins('health care'))).toEqual(new Set(cins('healthcare')))
    expect(top('infra blue peak')?.company.name).toContain('Bluepeak Infra')
  })

  it('never "corrects" one real word into another', () => {
    for (const { company } of find('bluepeak steels').results) expect(company.name).toContain('Steels')
  })
})

describe('4. Old names', () => {
  it.each([
    'Everline Foods Pvt Ltd',
    'Everline Foods Private Limited',
    'everline foods',
    'everlinefoods',
    'everlyne foods',
    'Evreline Fods Pvt Ltd',
  ])('%s surfaces Quillon Agro India and flags the old name', (query) => {
    const { company, match } = top(query)!
    expect(company.cin).toBe('U91543WB1991PTC100411')
    expect(company.name).toBe('Quillon Agro India Private Limited')
    expect(match?.field).toBe('oldName')
    expect(match?.hint).toBe('Matched old name: Everline Foods Pvt Ltd')
  })

  it('finds all 90 renamed companies by old name and flags each one', () => {
    expectAll(
      withOldName,
      ({ cin, oldName }) => {
        const hit = find(oldName!).results.find(({ company }) => company.cin === cin)
        return hit?.match?.field === 'oldName' && hit.match.hint === `Matched old name: ${oldName}`
      },
      ({ oldName, cin }) => `${oldName} ${cin}`,
    )
  })

  it('puts the current holder of a name above a company that used to have it', () => {
    const [first, second] = find('Quillon Textiles Private Limited').results
    expect(first?.match?.field).toBe('name')
    expect(second?.match?.field).toBe('oldName')
  })
})

describe('Match hints', () => {
  it('stays silent when the row already shows why it matched', () => {
    for (const query of ['girnar infra', 'girnar', 'infra girnar', '100274', 'U63241UP2023PTC100000', 'kerala']) {
      const { results } = find(query)
      const current = results.filter(({ match }) => match?.field !== 'oldName')
      expect(current.length, query).toBeGreaterThan(0)
      for (const { match } of current) expect(match?.hint, query).toBeNull()
    }
  })

  it('says a shared hint once, and keeps old-name hints on their row', () => {
    const { results } = find('qiullon agro')
    const shared = sharedHint(results)
    expect(shared).toBe('Similar spelling: “qiullon” read as “Quillon”')
    const hints = results.map((result) => rowHint(result, shared))
    expect(hints.filter((hint) => hint !== null)).toEqual(['Matched old name: Quillon Agro Private Limited'])
  })
})

describe('5. Near-twins', () => {
  it('returns both same-state twins, told apart by every other field', () => {
    const [a, b] = find('manthan logistics telangana').results.map(({ company }) => company)
    expect([a, b]).toEqual([
      expect.objectContaining({ cin: 'U98736TG2000PTC157129', state: 'Telangana', incorporated: '2000-12-05', status: 'Active', capital: 32_800_000 }),
      expect.objectContaining({ cin: 'U16488TG1997PTC100685', state: 'Telangana', incorporated: '1997-10-23', status: 'Active', capital: 42_900_000 }),
    ])
  })

  it('returns every company that shares a name, for all 132 repeated names', () => {
    const repeated = uniqueNames
      .map((name) => companies.filter((company) => company.name === name))
      .filter((group) => group.length > 1)
    expect(repeated).toHaveLength(132)
    expectAll(
      repeated,
      (group) => {
        const found = find(group[0]!.name)
        const same = found.results.slice(0, countSameName(found.results))
        return group.every((company) => same.some((result) => result.company === company))
      },
      (group) => group[0]!.name,
    )
  })

  it('has no two companies that look identical on screen without the CIN', () => {
    const looks = companies.map((c) => [c.name, c.state, c.incorporated, c.status, c.capital].join())
    expect(new Set(looks).size).toBe(600)
  })

  it('ranks "India" and Pvt/Ltd variants right below the exact name', () => {
    expect(find('Girnar Infra (India) Ltd').results.map(({ company, match }) => [company.name, match?.kind])).toEqual([
      ['Girnar Infra (India) Limited', 'exact'],
      ['Girnar Infra Private Limited', 'variant'],
      ['Girnar Infra Private Limited', 'variant'],
    ])
  })

  it('uses a state or year typed after the name to pick the right twin', () => {
    expect(top('manthan logistics karnataka')?.company.state).toBe('Karnataka')
    expect(top('manthan logistics 1994')?.company.cin).toBe('U41667KA1994PTC104110')
  })

  it('lists companies by state and year when no name is typed', () => {
    for (const query of ['kerala 2018', '2018 Kerala']) {
      const found = cins(query)
      const expected = companies.filter((c) => c.state === 'Kerala' && c.incorporated.startsWith('2018'))
      expect(expected.length).toBeGreaterThan(0)
      expect(new Set(found), query).toEqual(new Set(expected.map((c) => c.cin)))
    }
  })

  it('gives every renamed or repeated company a list of lookalikes that never includes itself', () => {
    for (const company of companies) {
      const similar = findSimilar(searchIndex, company).map((entry) => entry.company)
      expect(similar).not.toContain(company)
      const twins = companies.filter((other) => other !== company && other.name === company.name)
      for (const twin of twins) expect(similar).toContain(twin)
    }
  })
})

describe('CIN input', () => {
  it.each([
    'u63241up2023ptc100000',
    'U63241 UP 2023 PTC 100000',
    'CIN: U63241-UP-2023-PTC-100000',
    'CIN No. U63241UP2023PTC100000',
    'U63241UP2023PTC1OOOOO',
    'Chandika Textiles, U63241UP2023PTC100000',
    'U63241UP2023PTC100000 (Uttar Pradesh)',
  ])('%j is an exact match', (query) => {
    expect(top(query)?.match?.kind).toBe('cin-exact')
    expect(top(query)?.company).toBe(byCin.get('U63241UP2023PTC100000'))
  })

  it('offers a CIN with one wrong character, but says it is not exact', () => {
    expect(top('U63241UP2023PTC100001')?.match).toMatchObject({
      kind: 'cin-near',
      hint: '1 character differs from the CIN you typed',
    })
  })
})

describe('7. Edge cases', () => {
  it.each(['', '    ', '\n\t', '\u00a0\u200b '])('%j counts as empty and lists every company', (query) => {
    expect(find(query).query.status).toBe('empty')
    expect(find(query).results).toHaveLength(600)
  })

  it.each(['!!! ???', '🏭🏭', 'चंद्रिका', '%%%', '((('])('%j is reported as unsearchable', (query) => {
    expect(find(query).query.status).toBe('unsearchable')
    expect(find(query).results).toHaveLength(0)
  })

  it.each(['reliance foods', 'xqzw', 'tata', 'U99999ZZ1900PTC999999', '999999'])('%j matches nothing', (query) => {
    expect(find(query).results).toHaveLength(0)
  })

  it('does not mistake well-known companies that are not in the file for ones that are', () => {
    const absent = [
      'Tata', 'Reliance', 'Infosys', 'Wipro', 'Birla', 'Adani', 'Godrej', 'Mahindra', 'Bajaj', 'Amul',
      'Titan', 'Airtel', 'Zomato', 'Paytm', 'Flipkart', 'Haldiram', 'Patanjali', 'Parle', 'Dabur',
      'Vedanta', 'Hindalco', 'Maruti', 'Kotak', 'Axis', 'Lupin', 'Cipla', 'Biocon', 'Nestle', 'Marico',
      'Havells', 'Voltas', 'Britannia', 'Ashok Leyland', 'Eicher', 'Pidilite', 'Berger', 'Raymond',
      'Tata Steel', 'Mahindra Logistics', 'Sun Pharma', 'Shree Cement', 'Ambuja', 'Jindal', 'Essar',
    ]
    expectAll(
      absent,
      (name) => find(name).results.length === 0,
      (name) => `${name} → ${top(name)?.company.name} (${top(name)?.match?.kind})`,
    )
  })

  it('calls an extra word an extra word, not a misspelling', () => {
    for (const query of ['manthan logistics xy', 'xy manthan logistics', 'girnar infra zz']) {
      expect(top(query)?.match?.kind, query).toBe('partial')
      expect(top(query)?.match?.hint, query).toMatch(/^Only /)
    }
    expect(top('girnarinfraa')?.match?.kind).toBe('fuzzy')
  })

  it('shows only the closest partial matches', () => {
    const { results } = find('manthan logistics exports')
    expect(results[0]?.match?.kind).toBe('partial')
    expectAll(results, ({ company }) => stems(company).includes('manthanlogistics'), ({ company }) => company.name)
  })

  it('uses at most 150 characters', () => {
    expect(MAX_QUERY_LENGTH).toBe(150)
    expect(top(`girnar infra${' '.repeat(150)}zzzz`)?.match?.kind).toBe('exact')
    expect(find('a'.repeat(100_000)).results).toHaveLength(0)
    expect(() => find('🏭'.repeat(5000))).not.toThrow()
  })

  it.each([
    '<script>alert(1)</script>', '.*+?^${}()|[]\\', "'; DROP TABLE--", '__proto__', 'constructor',
    'girnar constructor', 'toString valueOf', '\ud83c', '%E0%A4%A', '-1', '0', '....',
  ])('%j does not throw', (query) => {
    expect(() => find(query)).not.toThrow()
  })
})
