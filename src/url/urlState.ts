import { byCin, YEAR_BOUNDS } from '../data/companies'
import { STATES, STATUSES } from '../data/types'
import {
  CAPITAL_BANDS,
  normalizeYears,
  SORTS,
  type CapitalBand,
  type Filters,
  type Sort,
} from '../filters/filters'
import { COMPANY_TYPES, type CompanyType } from '../lib/cin'
import { clampQuery } from '../search/parseQuery'
import { isStateCode, mentionsCode, type StateCode } from '../search/stateCodes'

export interface UrlState {
  query: string
  /** A state code in the query that the user asked to keep as plain text. */
  literal: StateCode | null
  filters: Filters
  sort: Sort
  /** CIN of the company whose details are open. */
  company: string | null
}

/** Unknown or misspelled values in a link are ignored rather than trusted. */
export function readUrl(search: string): UrlState {
  const params = new URLSearchParams(search)
  const pick = <T extends string>(name: string, options: readonly T[]) => {
    const values = params.getAll(name)
    return options.filter((option) => values.includes(option))
  }
  const year = (name: string) => {
    const value = params.get(name) ?? ''
    return /^\d{4}$/.test(value) ? Number(value) : null
  }

  const query = clampQuery(params.get('q') ?? '').text
  const literal = params.get('literal') ?? ''
  const sort = params.get('sort') ?? ''
  const company = params.get('company')?.toUpperCase() ?? ''
  return {
    query,
    literal: isStateCode(literal) && mentionsCode(query, literal) ? literal : null,
    filters: {
      states: pick('state', STATES),
      statuses: pick('status', STATUSES),
      types: pick('type', Object.keys(COMPANY_TYPES) as CompanyType[]),
      ...normalizeYears(year('from'), year('to'), YEAR_BOUNDS),
      bands: pick('capital', Object.keys(CAPITAL_BANDS) as CapitalBand[]),
    },
    sort: Object.hasOwn(SORTS, sort) ? (sort as Sort) : 'relevance',
    company: byCin.has(company) ? company : null,
  }
}

export function writeUrl({ query, literal, filters, sort, company }: UrlState): string {
  const params = new URLSearchParams()
  const q = query.replace(/\s+/g, ' ').trim()
  if (q) params.set('q', q)
  if (literal && mentionsCode(q, literal)) params.set('literal', literal)
  for (const state of filters.states) params.append('state', state)
  for (const status of filters.statuses) params.append('status', status)
  for (const type of filters.types) params.append('type', type)
  if (filters.yearFrom !== null) params.set('from', String(filters.yearFrom))
  if (filters.yearTo !== null) params.set('to', String(filters.yearTo))
  for (const band of filters.bands) params.append('capital', band)
  if (sort !== 'relevance') params.set('sort', sort)
  if (company) params.set('company', company)
  const text = params.toString()
  return text ? `?${text}` : ''
}
