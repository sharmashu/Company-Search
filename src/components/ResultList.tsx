import { memo, useState } from 'react'
import { rowHint } from '../search/hints'
import type { SearchResult } from '../search/search'
import { Button } from './Button'
import { ResultRow } from './ResultRow'

const PAGE = 25

interface Props {
  results: SearchResult[]
  /** A hint already shown above the list, so rows don't repeat it. */
  shared: string | null
  /** The search text to mark in the names. */
  highlight: string
  /** Address of this search, filters and order. A new one starts at the top again. */
  view: string
  onOpen: (cin: string) => void
}

/** Memoized, so opening and closing the details panel does not redraw every row. */
export const ResultList = memo(function ResultList(props: Props) {
  const { results, shared, highlight, view, onOpen } = props
  // Kept with its view rather than reset by a remount, so companies that keep
  // their place stay still and only new or moved ones fade in.
  const [page, setPage] = useState({ view, shown: PAGE })
  const shown = page.view === view ? page.shown : PAGE
  const left = results.length - shown

  return (
    <>
      <ol aria-label="Companies">
        {results.slice(0, shown).map((result) => (
          <ResultRow
            key={result.company.cin}
            result={result}
            href={`${view}${view ? '&' : '?'}company=${result.company.cin}`}
            hint={rowHint(result, shared)}
            highlight={highlight}
            onOpen={() => onOpen(result.company.cin)}
          />
        ))}
      </ol>
      {left > 0 && (
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <Button look="secondary" onClick={() => setPage({ view, shown: shown + PAGE })}>
            Show {Math.min(PAGE, left)} more
          </Button>
          <p className="text-muted tabular-nums">
            {shown} of {results.length}
          </p>
        </div>
      )}
    </>
  )
})
