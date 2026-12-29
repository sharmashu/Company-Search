import { describe, expect, it } from 'vitest'
import { companies, searchIndex, YEAR_BOUNDS } from '../data/companies'
import { STATES, STATUSES } from '../data/types'
import { search } from '../search/search'
import {
  applyFilters,
  CAPITAL_BANDS,
  countChoices,
  describeFilters,
  effectiveSort,
  hasFilters,
  NO_FILTERS,
  normalizeYears,
  sortResults,
  SORTS,
  type CapitalBand,
  type Filters,
  type Sort,
} from './filters'

const all = search(searchIndex, '').results

describe('6. Filters', () => {
  it('gives the right companies for all 40 state and status pairs', () => {
    let total = 0
    for (const state of STATES) {
      for (const status of STATUSES) {
        const found = applyFilters(all, { ...NO_FILTERS, states: [state], statuses: [status] })
        const expected = companies.filter((c) => c.state === state && c.status === status)
        expect(new Set(found.map(({ company }) => company))).toEqual(new Set(expected))
        total += found.length
      }
    }
    expect(total).toBe(600)
  })

  it('treats several choices in one filter as "or", and the two filters as "and"', () => {
    const found = applyFilters(all, { ...NO_FILTERS, states: ['Kerala', 'Delhi'], statuses: ['Active', 'Strike Off'] })
    const expected = companies.filter(
      (c) => ['Kerala', 'Delhi'].includes(c.state) && ['Active', 'Strike Off'].includes(c.status),
    )
    expect(found).toHaveLength(expected.length)
  })

  it('narrows a search without changing its order', () => {
    const { results } = search(searchIndex, 'manthan logistics')
    const found = applyFilters(results, { ...NO_FILTERS, states: ['Telangana'], statuses: ['Active'] })
    expect(found).toHaveLength(2)
    expect(found).toEqual(results.filter((result) => found.includes(result)))
  })

  it('shows beside each choice the number of companies it would give', () => {
    const filters: Filters = { ...NO_FILTERS, states: ['Kerala'], statuses: ['Active'] }
    const counts = countChoices(all, filters)
    for (const state of STATES) {
      const found = applyFilters(all, { ...filters, states: [state] })
      expect(counts.states.get(state) ?? 0, state).toBe(found.length)
    }
    for (const status of STATUSES) {
      const found = applyFilters(all, { ...filters, statuses: [status] })
      expect(counts.statuses.get(status) ?? 0, status).toBe(found.length)
    }
  })
})

const only = (filters: Partial<Filters>) =>
  applyFilters(all, { ...NO_FILTERS, ...filters }).map(({ company }) => company)

describe('Company type', () => {
  it('splits the file into 506 private and 94 public companies, by CIN', () => {
    const [ptc, plc] = [only({ types: ['PTC'] }), only({ types: ['PLC'] })]
    expect([ptc.length, plc.length]).toEqual([506, 94])
    expect(ptc.every((c) => c.name.endsWith('Private Limited'))).toBe(true)
    expect(plc.every((c) => !c.name.includes('Private'))).toBe(true)
    expect(only({ types: ['PTC', 'PLC'] })).toHaveLength(600)
  })
})

describe('Incorporation year range', () => {
  const years = (from: number | null, to: number | null) => normalizeYears(from, to, YEAR_BOUNDS)

  it('takes its limits from the file', () => {
    expect(YEAR_BOUNDS).toEqual({ min: 1985, max: 2024 })
  })

  it('includes both end years, down to the first and last day', () => {
    const found = only({ yearFrom: 2000, yearTo: 2005 })
    expect(found).toHaveLength(companies.filter((c) => c.incorporated >= '2000-01-01' && c.incorporated <= '2005-12-31').length)
    expect(new Set(found.map((c) => c.incorporated.slice(0, 4)))).toEqual(
      new Set(['2000', '2001', '2002', '2003', '2004', '2005']),
    )
  })

  it('counts every company once when the file is taken a year at a time', () => {
    let total = 0
    for (let year = 1985; year <= 2024; year++) total += only({ yearFrom: year, yearTo: year }).length
    expect(total).toBe(600)
  })

  it.each([
    ['turns a backwards range round', 2015, 2005, 2005, 2015],
    ['keeps a single year', 2010, 2010, 2010, 2010],
    ['drops limits that exclude nothing', 1985, 2024, null, null],
    ['moves years outside the file to the nearest one', 1900, 2010, null, 2010],
    ['keeps a range entirely after the file at its last year', 2030, 2040, 2024, null],
    ['keeps a range entirely before the file at its first year', 1800, 1900, null, 1985],
    ['turns round and trims at once', 3000, 1990, 1990, null],
    ['treats a missing side as open', 2010, null, 2010, null],
  ])('%s', (_, from, to, yearFrom, yearTo) => {
    expect(years(from, to)).toEqual({ yearFrom, yearTo })
  })
})

describe('Paid-up capital bands', () => {
  const bandsFor = (amount: number) =>
    (Object.keys(CAPITAL_BANDS) as CapitalBand[]).filter((band) => CAPITAL_BANDS[band].holds(amount))

  it.each([
    [0, 'under-50l'],
    [4_999_999, 'under-50l'],
    [5_000_000, '50l-2cr'],
    [20_000_000, '50l-2cr'],
    [20_000_001, 'over-2cr'],
  ])('puts ₹%i in %s and nowhere else', (amount, band) => {
    expect(bandsFor(amount)).toEqual([band])
  })

  it('puts every company in exactly one band: 67, 204 and 329', () => {
    expect(only({ bands: ['under-50l'] })).toHaveLength(67)
    expect(only({ bands: ['50l-2cr'] })).toHaveLength(204)
    expect(only({ bands: ['over-2cr'] })).toHaveLength(329)
    for (const { capital } of companies) expect(bandsFor(capital)).toHaveLength(1)
  })
})

describe('All filters together', () => {
  const full: Filters = {
    states: ['Kerala', 'Delhi'],
    statuses: ['Active'],
    types: ['PTC'],
    yearFrom: 2000,
    yearTo: 2020,
    bands: ['50l-2cr', 'over-2cr'],
  }

  it('needs every filter to hold', () => {
    const expected = companies.filter(
      (c) =>
        (c.state === 'Kerala' || c.state === 'Delhi') &&
        c.status === 'Active' &&
        c.cin.includes('PTC') &&
        c.incorporated.slice(0, 4) >= '2000' &&
        c.incorporated.slice(0, 4) <= '2020' &&
        c.capital >= 5_000_000,
    )
    expect(expected.length).toBeGreaterThan(0)
    expect(new Set(only(full))).toEqual(new Set(expected))
  })

  it('counts the type and capital choices with every other filter kept', () => {
    const counts = countChoices(all, full)
    for (const type of ['PTC', 'PLC'] as const) {
      expect(counts.types.get(type) ?? 0, type).toBe(only({ ...full, types: [type] }).length)
    }
    for (const band of Object.keys(CAPITAL_BANDS) as CapitalBand[]) {
      expect(counts.bands.get(band) ?? 0, band).toBe(only({ ...full, bands: [band] }).length)
    }
  })

  it('lists each active filter, and removing them one by one leaves none', () => {
    expect(describeFilters(full).map(({ label }) => label)).toEqual([
      'Kerala',
      'Delhi',
      'Active',
      'Private limited',
      'Incorporated 2000 to 2020',
      '₹50 L to ₹2 Cr',
      'Over ₹2 Cr',
    ])
    let filters = full
    for (let steps = 7; steps > 0; steps--) {
      expect(describeFilters(filters)).toHaveLength(steps)
      filters = describeFilters(filters)[0]!.without
    }
    expect(filters).toEqual(NO_FILTERS)
    expect(hasFilters(filters)).toBe(false)
  })
})

describe('6. Sorting', () => {
  const list = (sort: Sort) => sortResults(all, sort).map(({ company }) => company)
  const inOrder = <T>(items: T[], ok: (a: T, b: T) => boolean) =>
    items.every((item, i) => i === 0 || ok(items[i - 1]!, item))

  it.each([
    ['name', (a, b) => a.name.localeCompare(b.name, 'en') <= 0],
    ['newest', (a, b) => a.incorporated >= b.incorporated],
    ['oldest', (a, b) => a.incorporated <= b.incorporated],
    ['capital-high', (a, b) => a.capital >= b.capital],
    ['capital-low', (a, b) => a.capital <= b.capital],
  ] as [Sort, (a: (typeof companies)[0], b: (typeof companies)[0]) => boolean][])(
    '%s orders all 600 companies correctly',
    (sort, ok) => {
      expect(list(sort)).toHaveLength(600)
      expect(inOrder(list(sort), ok)).toBe(true)
    },
  )

  it('orders best match by score', () => {
    const { results } = search(searchIndex, 'girnar infra')
    expect(inOrder(sortResults(results, 'relevance'), (a, b) => a.match!.score >= b.match!.score)).toBe(true)
  })

  it('gives the same order whatever order the rows arrive in', () => {
    for (const sort of Object.keys(SORTS) as Sort[]) {
      if (sort === 'relevance') continue
      expect(sortResults([...all].reverse(), sort)).toEqual(sortResults(all, sort))
    }
  })

  it('leaves the original list alone', () => {
    const before = [...all]
    sortResults(all, 'capital-low')
    expect(all).toEqual(before)
  })

  it('falls back to A to Z when there is no search to rank by', () => {
    expect(effectiveSort('relevance', false)).toBe('name')
    expect(effectiveSort('relevance', true)).toBe('relevance')
    expect(applyFilters(all, NO_FILTERS)).toHaveLength(600)
  })
})
