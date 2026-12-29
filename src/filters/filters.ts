import type { Company, State, Status } from '../data/types'
import { COMPANY_TYPES, splitCin, type CompanyType } from '../lib/cin'
import type { SearchResult } from '../search/search'

const LAKH = 100_000
const CRORE = 100 * LAKH

/** Every amount falls in exactly one band. ₹50 L and ₹2 Cr themselves belong to the middle one. */
export const CAPITAL_BANDS = {
  'under-50l': { label: 'Under ₹50 L', holds: (amount: number) => amount < 50 * LAKH },
  '50l-2cr': {
    label: '₹50 L to ₹2 Cr',
    holds: (amount: number) => amount >= 50 * LAKH && amount <= 2 * CRORE,
  },
  'over-2cr': { label: 'Over ₹2 Cr', holds: (amount: number) => amount > 2 * CRORE },
} as const

export type CapitalBand = keyof typeof CAPITAL_BANDS

export interface Filters {
  states: State[]
  statuses: Status[]
  types: CompanyType[]
  /** Null means no limit on that side. */
  yearFrom: number | null
  yearTo: number | null
  bands: CapitalBand[]
}

export interface YearBounds {
  min: number
  max: number
}

export const NO_FILTERS: Filters = {
  states: [],
  statuses: [],
  types: [],
  yearFrom: null,
  yearTo: null,
  bands: [],
}

/**
 * Makes any pair of years usable: a backwards range is turned round, years outside
 * the data move to the nearest real one, and a limit that excludes nothing is dropped.
 */
export function normalizeYears(
  from: number | null,
  to: number | null,
  { min, max }: YearBounds,
): Pick<Filters, 'yearFrom' | 'yearTo'> {
  const clamp = (year: number) => Math.min(max, Math.max(min, year))
  const [low, high] = [clamp(from ?? min), clamp(to ?? max)].sort((a, b) => a - b) as [number, number]
  return { yearFrom: low === min ? null : low, yearTo: high === max ? null : high }
}

const yearOf = (company: Company) => Number(company.incorporated.slice(0, 4))

/** Within one filter, any choice counts. Across filters, all must hold. */
function matchesFilters(company: Company, filters: Filters): boolean {
  const { states, statuses, types, yearFrom, yearTo, bands } = filters
  return (
    (states.length === 0 || states.includes(company.state)) &&
    (statuses.length === 0 || statuses.includes(company.status)) &&
    (types.length === 0 || types.includes(splitCin(company.cin).type)) &&
    (yearFrom === null || yearOf(company) >= yearFrom) &&
    (yearTo === null || yearOf(company) <= yearTo) &&
    (bands.length === 0 || bands.some((band) => CAPITAL_BANDS[band].holds(company.capital)))
  )
}

export const applyFilters = (results: SearchResult[], filters: Filters) =>
  results.filter(({ company }) => matchesFilters(company, filters))

export interface ActiveFilter {
  label: string
  /** The filters as they would be without this one. */
  without: Filters
}

const without = <T>(list: T[], item: T) => list.filter((other) => other !== item)

function yearLabel({ yearFrom, yearTo }: Filters): string {
  if (yearFrom === yearTo) return `Incorporated ${yearFrom}`
  if (yearTo === null) return `Incorporated ${yearFrom} or later`
  if (yearFrom === null) return `Incorporated ${yearTo} or earlier`
  return `Incorporated ${yearFrom} to ${yearTo}`
}

/** The active filters kept inside "More filters", as removable items. */
export function describeMoreFilters(filters: Filters): ActiveFilter[] {
  const { types, yearFrom, yearTo, bands } = filters
  return [
    ...types.map((type) => ({
      label: COMPANY_TYPES[type],
      without: { ...filters, types: without(types, type) },
    })),
    ...(yearFrom !== null || yearTo !== null
      ? [{ label: yearLabel(filters), without: { ...filters, yearFrom: null, yearTo: null } }]
      : []),
    ...bands.map((band) => ({
      label: CAPITAL_BANDS[band].label,
      without: { ...filters, bands: without(bands, band) },
    })),
  ]
}

/** Every active filter, as removable items. */
export function describeFilters(filters: Filters): ActiveFilter[] {
  const { states, statuses } = filters
  return [
    ...states.map((state) => ({
      label: state,
      without: { ...filters, states: without(states, state) },
    })),
    ...statuses.map((status) => ({
      label: status,
      without: { ...filters, statuses: without(statuses, status) },
    })),
    ...describeMoreFilters(filters),
  ]
}

export const hasFilters = (filters: Filters) => describeFilters(filters).length > 0

/** How many results each choice would give, keeping the other filters as they are. */
export function countChoices(results: SearchResult[], filters: Filters) {
  const tally = <T>(relaxed: Partial<Filters>, choiceOf: (company: Company) => T) => {
    const counts = new Map<T, number>()
    for (const { company } of applyFilters(results, { ...filters, ...relaxed })) {
      const choice = choiceOf(company)
      counts.set(choice, (counts.get(choice) ?? 0) + 1)
    }
    return counts
  }
  const bandOf = ({ capital }: Company) =>
    (Object.keys(CAPITAL_BANDS) as CapitalBand[]).find((band) => CAPITAL_BANDS[band].holds(capital))!

  return {
    states: tally({ states: [] }, (company) => company.state),
    statuses: tally({ statuses: [] }, (company) => company.status),
    types: tally({ types: [] }, (company) => splitCin(company.cin).type),
    bands: tally({ bands: [] }, bandOf),
  }
}

export type ChoiceCounts = ReturnType<typeof countChoices>

export const SORTS = {
  relevance: 'Best match',
  name: 'Name A to Z',
  newest: 'Newest first',
  oldest: 'Oldest first',
  'capital-high': 'Highest capital',
  'capital-low': 'Lowest capital',
} as const

export type Sort = keyof typeof SORTS

/** Without a search there is no "best match", so the list falls back to A to Z. */
export const effectiveSort = (sort: Sort, hasQuery: boolean): Sort =>
  sort === 'relevance' && !hasQuery ? 'name' : sort

const byName = (a: Company, b: Company) =>
  a.name.localeCompare(b.name, 'en') ||
  b.incorporated.localeCompare(a.incorporated) ||
  a.cin.localeCompare(b.cin)

const COMPARE: Record<Exclude<Sort, 'relevance'>, (a: Company, b: Company) => number> = {
  name: byName,
  newest: (a, b) => b.incorporated.localeCompare(a.incorporated) || byName(a, b),
  oldest: (a, b) => a.incorporated.localeCompare(b.incorporated) || byName(a, b),
  'capital-high': (a, b) => b.capital - a.capital || byName(a, b),
  'capital-low': (a, b) => a.capital - b.capital || byName(a, b),
}

export function sortResults(results: SearchResult[], sort: Sort): SearchResult[] {
  if (sort === 'relevance') return results
  const compare = COMPARE[sort]
  return [...results].sort((a, b) => compare(a.company, b.company))
}
