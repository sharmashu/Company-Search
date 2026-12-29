import { ArrowRight } from 'lucide-react'
import type { MouseEvent } from 'react'
import { formatCapital, formatDate, formatRupees } from '../lib/format'
import type { SearchResult } from '../search/search'
import { CinText } from './CinText'
import { CopyButton } from './CopyButton'
import { HighlightText } from './HighlightText'
import { StatusPill } from './StatusPill'

/**
 * At rest a row is plain text on the page. Pointing at it, or reaching its name with
 * the keyboard, raises it into a card: the ::before layer is that card, and covers the
 * divider lines above and below. All movement is behind motion-safe.
 */
const ROW = [
  'group relative isolate cursor-pointer border-b border-line py-5 sm:pb-4',
  'motion-safe:animate-enter',
  'transition-[translate] duration-200 ease-out motion-reduce:transition-none',
  'motion-safe:hover:-translate-y-0.5 motion-safe:has-[h3_:focus-visible]:-translate-y-0.5',
].join(' ')

const CARD = [
  'before:absolute before:-inset-x-3 before:-inset-y-px before:-z-10 sm:before:-inset-x-5',
  'before:rounded-xl before:border before:border-line before:bg-raised before:shadow-lift',
  'before:opacity-0 before:transition-opacity before:duration-200 before:ease-out',
  'hover:before:opacity-100 has-[h3_:focus-visible]:before:opacity-100',
  'motion-reduce:before:transition-none',
].join(' ')

const CUE = [
  'pointer-events-none absolute right-0 bottom-6 hidden items-center gap-1 text-sm font-medium text-accent lg:flex',
  'opacity-0 transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none',
  'motion-safe:-translate-x-1.5 motion-safe:group-hover:translate-x-0 motion-safe:group-has-[h3_:focus-visible]:translate-x-0',
  'group-hover:opacity-100 group-has-[h3_:focus-visible]:opacity-100',
].join(' ')

/** Ctrl, Cmd, Shift and Alt clicks ask the browser for a new tab, a window or a download. */
const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey

interface Props {
  result: SearchResult
  /** Address of this view with this company open. */
  href: string
  /** Why this row matched, only when the row itself doesn't show it. */
  hint: string | null
  /** The search, without a state code. Its words are marked in the names. */
  highlight: string
  onOpen: () => void
}

export function ResultRow({ result: { company, match }, href, hint, highlight, onOpen }: Props) {
  const { cin, name, oldName, state, incorporated, status, capital } = company
  const matchedOldName = match?.field === 'oldName'

  return (
    <li
      // The name is a real link. A plain click on it, or anywhere else on the row, opens
      // the panel here. Any other click is left alone, so the browser can open a new tab.
      onClick={(event) => {
        const target = event.target as HTMLElement
        if (target.closest('button') || !isPlainClick(event)) return
        const selectingText = !target.closest('a') && window.getSelection()?.toString()
        if (selectingText) return
        event.preventDefault()
        onOpen()
      }}
      className={`${ROW} ${CARD}`}
    >
      <h3 className="text-lg leading-snug font-semibold tracking-tight sm:pr-44">
        <a
          href={href}
          aria-haspopup="dialog"
          className="rounded-sm wrap-anywhere text-ink decoration-accent/40 decoration-1 underline-offset-4 hover:underline"
        >
          <HighlightText text={name} query={highlight} />
        </a>
      </h3>
      {hint && !matchedOldName && <p className="mt-0.5 wrap-anywhere text-accent">{hint}</p>}
      {oldName && (
        <p className={`mt-0.5 wrap-anywhere ${matchedOldName ? 'text-accent' : 'text-muted'}`}>
          {matchedOldName ? 'Matched old name: ' : 'Formerly '}
          <HighlightText text={oldName} query={highlight} />
        </p>
      )}

      {/* Fixed columns on wide screens, so companies with the same name compare line by line. */}
      <dl className="mt-2 grid grid-cols-2 items-center gap-x-4 gap-y-1 text-muted sm:mt-1.5 lg:grid-cols-[17rem_9rem_8rem_1fr]">
        <div className="col-span-2 flex items-center lg:col-span-1">
          <dt className="sr-only">CIN</dt>
          <dd className="flex items-center gap-0.5 text-ink">
            <CinText cin={cin} range={match?.cinRange} />
            <CopyButton compact text={cin} label={`Copy CIN ${cin}`} />
          </dd>
        </div>
        <div>
          <dt className="sr-only">State</dt>
          <dd>{state}</dd>
        </div>
        <div className="max-lg:text-right">
          <dt className="sr-only">Incorporated</dt>
          <dd>{formatDate(incorporated)}</dd>
        </div>
        <div>
          <dt className="sr-only">Paid-up capital</dt>
          <dd className="tabular-nums" title={formatRupees(capital)}>
            {formatCapital(capital)} <span aria-hidden>paid up</span>
          </dd>
        </div>
        <div className="max-sm:text-right sm:absolute sm:top-5 sm:right-0">
          <dt className="sr-only">Status</dt>
          <dd>
            <StatusPill status={status} />
          </dd>
        </div>
      </dl>

      <span aria-hidden className={CUE}>
        View details <ArrowRight className="size-4" />
      </span>
    </li>
  )
}
