import { useId } from 'react'
import { YEAR_BOUNDS } from '../data/companies'
import {
  CAPITAL_BANDS,
  describeMoreFilters,
  normalizeYears,
  type CapitalBand,
  type ChoiceCounts,
  type Filters,
} from '../filters/filters'
import { COMPANY_TYPES, type CompanyType } from '../lib/cin'
import { CheckList } from './CheckList'
import { Popover } from './Popover'
import { Select } from './Select'

const { min, max } = YEAR_BOUNDS
const YEARS = Array.from({ length: max - min + 1 }, (_, i) => min + i)

interface YearProps {
  label: string
  value: number
  onChange: (year: number) => void
}

function YearSelect({ label, value, onChange }: YearProps) {
  const id = useId()
  return (
    <div className="flex-1">
      <label htmlFor={id} className="mb-1 block text-sm text-muted">
        {label}
      </label>
      <Select id={id} value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {YEARS.map((year) => (
          <option key={year}>{year}</option>
        ))}
      </Select>
    </div>
  )
}

interface Props {
  filters: Filters
  counts: ChoiceCounts
  onFilters: (filters: Filters) => void
}

/** The less-used filters, one click away so the bar stays short. */
export function MoreFilters({ filters, counts, onFilters }: Props) {
  const active = describeMoreFilters(filters).length
  const from = filters.yearFrom ?? min
  const to = filters.yearTo ?? max
  // Picking a "From" later than "To" turns the pair round instead of emptying the list.
  const setYears = (nextFrom: number, nextTo: number) =>
    onFilters({ ...filters, ...normalizeYears(nextFrom, nextTo, YEAR_BOUNDS) })

  return (
    <Popover
      active={active > 0}
      narrowEdge="left"
      text={
        <>
          <span className="truncate">
            {/* The badge needs the room on phones. */}
            <span className={active > 0 ? 'max-sm:hidden' : ''}>More</span>{' '}
            <span className={active > 0 ? 'max-sm:capitalize' : ''}>filters</span>
          </span>{' '}
          {active > 0 && (
            <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-accent px-1.5 text-xs font-semibold text-on-accent tabular-nums">
              {active} <span className="sr-only">on</span>
            </span>
          )}
        </>
      }
    >
      <CheckList
        legend="Company type"
        showLegend
        options={Object.keys(COMPANY_TYPES) as CompanyType[]}
        labelOf={(type) => `${COMPANY_TYPES[type]} (${type})`}
        selected={filters.types}
        counts={counts.types}
        onChange={(types) => onFilters({ ...filters, types })}
      />
      <fieldset className="mt-1.5 border-t border-line px-3 pt-2.5 pb-3">
        <legend className="sr-only">Year incorporated</legend>
        <p aria-hidden className="mb-1.5 text-sm text-muted">
          Year incorporated
        </p>
        <div className="flex gap-2.5">
          <YearSelect label="From" value={from} onChange={(year) => setYears(year, to)} />
          <YearSelect label="To" value={to} onChange={(year) => setYears(from, year)} />
        </div>
      </fieldset>
      <div className="border-t border-line pt-1.5">
        <CheckList
          legend="Paid-up capital"
          showLegend
          options={Object.keys(CAPITAL_BANDS) as CapitalBand[]}
          labelOf={(band) => CAPITAL_BANDS[band].label}
          selected={filters.bands}
          counts={counts.bands}
          onChange={(bands) => onFilters({ ...filters, bands })}
        />
      </div>
    </Popover>
  )
}
