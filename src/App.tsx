import { Download } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from './components/Button'
import { CompanyPanel } from './components/CompanyPanel'
import { CopyButton } from './components/CopyButton'
import { EmptyState } from './components/EmptyState'
import { FilterBar } from './components/FilterBar'
import { ResultList } from './components/ResultList'
import { FilterPills } from './components/FilterPills'
import { Pill } from './components/Pill'
import { Samples } from './components/Samples'
import { SearchBox } from './components/SearchBox'
import { ThemeToggle } from './components/ThemeToggle'
import { byCin, companies, searchIndex } from './data/companies'
import {
  applyFilters,
  countChoices,
  describeMoreFilters,
  effectiveSort,
  hasFilters,
  NO_FILTERS,
  sortResults,
} from './filters/filters'
import { downloadCsv } from './lib/csv'
import { plural } from './lib/format'
import { countSameName, sharedHint } from './search/hints'
import { clampQuery } from './search/parseQuery'
import { search } from './search/search'
import { mentionsCode, STATE_CODES } from './search/stateCodes'
import { writeUrl } from './url/urlState'
import { useUrlState } from './url/useUrlState'

const WIDTH = 'mx-auto w-full max-w-5xl px-5 sm:px-8'

export function App() {
  const { state, update, openCompany, closeCompany } = useUrlState()
  const { query, literal, filters } = state
  // The search that had to be shortened, so the note leaves with it, also on Back.
  const [cutQuery, setCutQuery] = useState(() => {
    const { text, wasCut } = clampQuery(new URLSearchParams(window.location.search).get('q') ?? '')
    return wasCut ? text : null
  })
  const wasCut = query === cutQuery

  const response = useMemo(() => search(searchIndex, query, { literal }), [query, literal])
  const hasQuery = response.query.status === 'ok'
  const isStart = response.query.status === 'empty'
  const sort = effectiveSort(state.sort, hasQuery)
  const counts = useMemo(() => countChoices(response.results, filters), [response, filters])
  const visible = useMemo(
    () => sortResults(applyFilters(response.results, filters), sort),
    [response, filters, sort],
  )
  const { stateCode } = response.query
  const moreActive = describeMoreFilters(filters)
  const shared = sharedHint(visible)
  const sameName = countSameName(visible)

  const header = useRef<HTMLElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const setQuery = (raw: string) => {
    const { text, wasCut: cut } = clampQuery(raw)
    setCutQuery(cut ? text : null)
    // "Read it as text" lasts as long as the code itself is still there.
    const keep = literal && mentionsCode(text, literal) ? literal : null
    update({ query: text, literal: keep }, 'typing')
    // Typing in the sticky search box from far down the list: show the new results.
    const start = header.current?.offsetHeight ?? 0
    if (window.scrollY > start) window.scrollTo(0, start)
  }
  const pickSample = (sample: string) => {
    update({ query: sample, literal: null, filters: NO_FILTERS, sort: 'relevance' })
    window.scrollTo(0, 0)
  }

  const text = query.trim()
  useEffect(() => {
    document.title = text ? `${text} | Company search` : 'Company search'
  }, [text])

  const open = state.company ? byCin.get(state.company) : undefined
  const viewUrl = writeUrl({ ...state, company: null })
  const summary =
    visible.length === companies.length
      ? `All ${companies.length} companies`
      : plural(visible.length, 'company', 'companies')

  return (
    <div className="flex min-h-dvh flex-col">
      <header ref={header} className="pt-10 sm:pt-16">
        <div className={`${WIDTH} flex items-start justify-between gap-6`}>
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Find a company
            </h1>
            <p className="mt-2 text-lg text-pretty text-muted">
              Search by name, old name or CIN. Typos are fine.
            </p>
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* Sticks to the top. The fade keeps rows from being cut off by a hard edge. */}
      <div className="sticky top-0 z-30 bg-linear-to-b from-page from-85% to-transparent pt-5 pb-5">
        <div className={WIDTH}>
          <SearchBox input={input} value={query} wasCut={wasCut} onChange={setQuery} />
        </div>
      </div>

      <main className={`${WIDTH} flex-1 pb-20`}>
        <FilterBar
          filters={filters}
          counts={counts}
          sort={sort}
          hasQuery={hasQuery}
          canClear={hasFilters(filters) || state.sort !== 'relevance'}
          onFilters={(next) => update({ filters: next })}
          onSort={(next) => update({ sort: next })}
          onClear={() => update({ filters: NO_FILTERS, sort: 'relevance' })}
        />

        {(stateCode || moreActive.length > 0) && (
          <ul aria-label="Applied to this list" className="mt-3 flex flex-wrap gap-2">
            {stateCode && (
              <li>
                <Pill
                  quiet
                  action={`“${stateCode}” read as ${STATE_CODES[stateCode]}. Search for it as text instead`}
                  onRemove={() => {
                    update({ literal: stateCode })
                    input.current?.focus()
                  }}
                >
                  “{stateCode}” read as {STATE_CODES[stateCode]}
                </Pill>
              </li>
            )}
            {visible.length > 0 && (
              <FilterPills active={moreActive} onFilters={(next) => update({ filters: next })} />
            )}
          </ul>
        )}

        {isStart && !hasFilters(filters) && (
          <div className="mt-7 gap-x-4 sm:flex sm:items-baseline">
            <h2 className="mb-2.5 text-muted sm:mb-0">Try</h2>
            <Samples onPick={pickSample} />
          </div>
        )}

        <div className="mt-7 border-b border-line pb-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <h2 aria-live="polite" className="text-lg font-semibold">
              {summary}
            </h2>
            <div className="-mx-2.5 flex sm:-mr-3 sm:ml-0">
              <CopyButton
                key={viewUrl}
                text={window.location.origin + window.location.pathname + viewUrl}
                label="Copy link"
                icon="link"
              />
              <Button
                look="quiet"
                disabled={visible.length === 0}
                title={`Download ${summary.toLowerCase()} as a spreadsheet file`}
                onClick={() => downloadCsv(visible.map(({ company }) => company), 'companies.csv')}
              >
                <Download aria-hidden className="size-4" />
                Export CSV
              </Button>
            </div>
          </div>
          {shared && <p className="max-w-prose text-muted">No exact match. {shared}.</p>}
          {sameName > 1 && (
            <p className="max-w-prose text-muted">
              {sameName < visible.length ? sameName : sameName === 2 ? 'Both' : 'All'} have this exact name. Check the CIN, state and year.
            </p>
          )}
        </div>

        {visible.length > 0 ? (
          <ResultList
            view={viewUrl}
            results={visible}
            shared={shared}
            highlight={response.query.text}
            onOpen={openCompany}
          />
        ) : (
          <EmptyState
            query={query}
            wasCut={wasCut}
            response={response}
            filters={filters}
            onFilters={(next) => update({ filters: next })}
            onClearSearch={() => setQuery('')}
            onPick={pickSample}
          />
        )}
      </main>

      <footer className="border-t border-line py-8 text-sm text-muted">
        <p className={WIDTH}>
          All {companies.length} companies here are made up. This is a take-home project for FileSure, not
          an official register.
        </p>
      </footer>

      {open && (
        <CompanyPanel
          company={open}
          onOpen={openCompany}
          onClose={closeCompany}
        />
      )}
    </div>
  )
}
