import { describe, expect, it } from 'vitest'
import { STATES, STATUSES } from '../data/types'
import { NO_FILTERS, SORTS, type Filters, type Sort } from '../filters/filters'
import { readUrl, writeUrl, type UrlState } from './urlState'

const EMPTY: UrlState = {
  query: '',
  literal: null,
  filters: NO_FILTERS,
  sort: 'relevance',
  company: null,
}

describe('6. Shareable links', () => {
  it('survives a round trip with every filter on and awkward characters', () => {
    const state: UrlState = {
      query: 'a & b=c #100% + रु ?',
      literal: null,
      filters: {
        states: [...STATES],
        statuses: [...STATUSES],
        types: ['PTC', 'PLC'],
        yearFrom: 1999,
        yearTo: 2015,
        bands: ['under-50l', '50l-2cr', 'over-2cr'],
      },
      sort: 'capital-high',
      company: 'U63241UP2023PTC100000',
    }
    expect(readUrl(writeUrl(state))).toEqual(state)
  })

  it('survives a round trip for every sort', () => {
    for (const sort of Object.keys(SORTS) as Sort[]) {
      expect(readUrl(writeUrl({ ...EMPTY, sort })).sort).toBe(sort)
    }
  })

  it.each([
    ['company type', { types: ['PLC'] }, '?type=PLC'],
    ['first year', { yearFrom: 2010 }, '?from=2010'],
    ['last year', { yearTo: 1990 }, '?to=1990'],
    ['single year', { yearFrom: 2003, yearTo: 2003 }, '?from=2003&to=2003'],
    ['capital bands', { bands: ['under-50l', 'over-2cr'] }, '?capital=under-50l&capital=over-2cr'],
  ] as [string, Partial<Filters>, string][])('writes and reads back: %s', (_, filters, address) => {
    const state = { ...EMPTY, filters: { ...NO_FILTERS, ...filters } }
    expect(writeUrl(state)).toBe(address)
    expect(readUrl(address)).toEqual(state)
  })

  it('repairs a hand-edited year range and drops nonsense', () => {
    const years = (search: string) => {
      const { yearFrom, yearTo } = readUrl(search).filters
      return [yearFrom, yearTo]
    }
    expect(years('?from=2015&to=2005')).toEqual([2005, 2015])
    expect(years('?from=abc&to=20')).toEqual([null, null])
    expect(years('?from=-2005&to=2e3')).toEqual([null, null])
    expect(years('?from=1200&to=9999')).toEqual([null, null])
  })

  it('remembers a state code kept as text, but only while it is in the search', () => {
    const state = { ...EMPTY, query: 'manthan MH', literal: 'MH' as const }
    expect(writeUrl(state)).toBe('?q=manthan+MH&literal=MH')
    expect(readUrl(writeUrl(state))).toEqual(state)
    expect(writeUrl({ ...state, query: 'manthan' })).toBe('?q=manthan')
    expect(readUrl('?q=manthan&literal=MH').literal).toBeNull()
    expect(readUrl('?q=manthan+MH&literal=constructor').literal).toBeNull()
  })

  it('keeps the address clean in the default view', () => {
    expect(writeUrl(EMPTY)).toBe('')
    expect(writeUrl({ ...EMPTY, query: '   ' })).toBe('')
  })

  it('ignores values it does not know', () => {
    expect(readUrl('?state=Atlantis&status=active&sort=constructor&type=LLP&capital=toString')).toEqual(EMPTY)
    expect(readUrl('?q=%E0%A4%A&state=Kerala').filters.states).toEqual(['Kerala'])
  })

  it('cuts an oversized query to 150 characters', () => {
    expect(readUrl(`?q=${'x'.repeat(5000)}`).query).toHaveLength(150)
  })
})
