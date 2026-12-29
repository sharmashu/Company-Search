import { STATES, STATUSES } from '../data/types'
import { SORTS, type ChoiceCounts, type Filters, type Sort } from '../filters/filters'
import { Button } from './Button'
import { CheckList } from './CheckList'
import { MoreFilters } from './MoreFilters'
import { Popover } from './Popover'
import { Select } from './Select'

/** "All states", "Kerala", "3 states" */
const summarize = (selected: string[], many: string) =>
  selected.length === 0 ? `All ${many}` : selected.length === 1 ? selected[0]! : `${selected.length} ${many}`

interface Props {
  filters: Filters
  counts: ChoiceCounts
  sort: Sort
  /** "Best match" only makes sense while there is a search. */
  hasQuery: boolean
  canClear: boolean
  onFilters: (filters: Filters) => void
  onSort: (sort: Sort) => void
  onClear: () => void
}

/** Two columns on phones, four on tablets, one line on laptops. */
export function FilterBar(props: Props) {
  const { filters, counts, sort, hasQuery, canClear, onFilters, onSort, onClear } = props
  const sorts = (Object.keys(SORTS) as Sort[]).filter((key) => hasQuery || key !== 'relevance')
  const states = summarize(filters.states, 'states')
  const statuses = summarize(filters.statuses, 'statuses')

  return (
    <div
      role="group"
      aria-label="Filter and sort"
      className="grid grid-cols-2 gap-2.5 md:grid-cols-4 lg:flex lg:items-center"
    >
      <div className="lg:w-40">
        <Popover
          label={`State: ${states}`}
          text={<span className="truncate">{states}</span>}
          active={filters.states.length > 0}
          narrowEdge="left"
        >
          <CheckList
            legend="State"
            options={STATES}
            selected={filters.states}
            counts={counts.states}
            onChange={(next) => onFilters({ ...filters, states: next })}
          />
        </Popover>
      </div>
      <div className="lg:w-44">
        <Popover
          label={`Status: ${statuses}`}
          text={<span className="truncate">{statuses}</span>}
          active={filters.statuses.length > 0}
          narrowEdge="right"
        >
          <CheckList
            legend="Status"
            options={STATUSES}
            selected={filters.statuses}
            counts={counts.statuses}
            onChange={(next) => onFilters({ ...filters, statuses: next })}
          />
        </Popover>
      </div>
      <MoreFilters filters={filters} counts={counts} onFilters={onFilters} />
      {canClear && (
        <Button look="quiet" onClick={onClear} className="max-lg:order-last max-lg:col-span-full">
          Clear all
        </Button>
      )}
      <Select
        aria-label="Sort by"
        value={sort}
        onChange={(event) => onSort(event.target.value as Sort)}
        className="lg:ml-auto lg:w-44"
      >
        {sorts.map((key) => (
          <option key={key} value={key}>
            {SORTS[key]}
          </option>
        ))}
      </Select>
    </div>
  )
}
