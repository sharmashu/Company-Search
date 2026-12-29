import type { ReactNode } from 'react'
import { describeFilters, NO_FILTERS, type Filters } from '../filters/filters'
import { plural } from '../lib/format'
import type { SearchResponse } from '../search/search'
import { Button } from './Button'
import { FilterPills } from './FilterPills'
import { Samples } from './Samples'

interface Props {
  query: string
  /** The input was longer than a search can be. */
  wasCut: boolean
  response: SearchResponse
  filters: Filters
  onFilters: (filters: Filters) => void
  onClearSearch: () => void
  onPick: (query: string) => void
}

function describe({ query, wasCut, response }: Props): { heading: string; body: ReactNode } {
  const text = query.trim()
  const shortText = text.length > 60 ? `${text.slice(0, 60)}…` : text
  const hidden = response.results.length

  if (hidden > 0) {
    return {
      heading: 'No matches with these filters',
      body: `${plural(hidden, 'company', 'companies')} ${hidden === 1 ? 'appears' : 'appear'} without them.`,
    }
  }
  if (response.query.status === 'unsearchable') {
    return {
      heading: 'Type a name or CIN to search',
      body: 'Use English letters or numbers. Symbols on their own don’t match anything.',
    }
  }
  if (wasCut) {
    return {
      heading: 'That’s too long to match a company',
      body: 'Paste only the company name, or its 21-character CIN.',
    }
  }
  return {
    heading: `No company matches “${shortText}”`,
    body: 'Check the spelling, or type only the first word of the name. If you have the CIN, its last six digits are enough.',
  }
}

export function EmptyState(props: Props) {
  const { response, filters, onFilters, onClearSearch, onPick } = props
  const { heading, body } = describe(props)
  const hiddenByFilters = response.results.length > 0
  const active = describeFilters(filters)

  return (
    <section className="py-10 sm:py-14">
      <h2 className="text-2xl font-semibold tracking-tight wrap-anywhere">{heading}</h2>
      <p className="mt-2 max-w-prose text-lg text-pretty text-muted">{body}</p>

      {active.length > 0 && (
        <div className="mt-6">
          <h3 className="text-muted">Active filters</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            <FilterPills active={active} onFilters={onFilters} />
          </ul>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2.5">
        {active.length > 0 && (
          <Button look={hiddenByFilters ? 'primary' : 'secondary'} onClick={() => onFilters(NO_FILTERS)}>
            Clear filters
          </Button>
        )}
        {!hiddenByFilters && (
          <Button look="primary" onClick={onClearSearch} className="order-first">
            Clear search
          </Button>
        )}
      </div>

      {!hiddenByFilters && (
        <div className="mt-10">
          <h3 className="mb-3 text-muted">Or try one of these</h3>
          <Samples onPick={onPick} />
        </div>
      )}
    </section>
  )
}
