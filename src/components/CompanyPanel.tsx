import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { searchIndex } from '../data/companies'
import type { Company } from '../data/types'
import { COMPANY_TYPES, splitCin } from '../lib/cin'
import { formatCapital, formatDate, formatRupees } from '../lib/format'
import { findSimilar } from '../search/similar'
import { CinText } from './CinText'
import { CopyButton } from './CopyButton'
import { StatusPill } from './StatusPill'

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] items-baseline gap-x-4 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

interface Props {
  company: Company
  onOpen: (cin: string) => void
  onClose: () => void
}

/** Company details. A native <dialog> gives focus trapping, Escape and focus return. */
export function CompanyPanel({ company, onOpen, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const similar = useMemo(() => findSimilar(searchIndex, company), [company])
  const { listing, type, industry } = splitCin(company.cin)

  // A layout effect, so close() runs while the dialog is still on the page. Only then
  // does the browser put focus back on the row that opened it.
  useLayoutEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => element?.close()
  }, [])

  useEffect(() => {
    if (dialog.current) dialog.current.scrollTop = 0
  }, [company])

  const link = `${window.location.origin}${window.location.pathname}?company=${company.cin}`

  return (
    <dialog
      ref={dialog}
      aria-labelledby="company-name"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose() // the backdrop
      }}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-lg overflow-y-auto overscroll-contain bg-page text-ink shadow-float transition-[translate,opacity] duration-200 ease-out backdrop:bg-backdrop backdrop:transition-opacity backdrop:duration-200 motion-reduce:transition-none motion-reduce:backdrop:transition-none starting:open:translate-x-10 starting:open:opacity-0 starting:open:backdrop:opacity-0"
    >
      <div className="min-h-full px-5 py-6 sm:px-8 sm:py-8">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 pt-1.5">
            <h2 id="company-name" className="text-2xl leading-tight font-semibold tracking-tight wrap-anywhere">
              {company.name}
            </h2>
            {company.oldName && <p className="mt-1.5 text-muted">Formerly {company.oldName}</p>}
          </div>
          <button
            type="button"
            aria-label="Close details"
            onClick={onClose}
            className="-mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-mist hover:text-ink"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-between rounded-xl bg-mist py-1.5 pr-1.5 pl-4">
          <CinText cin={company.cin} />
          <CopyButton key={company.cin} text={company.cin} label="Copy CIN" shortLabel="Copy" />
        </div>

        <dl className="mt-4">
          <Fact label="Status">
            <StatusPill status={company.status} />
          </Fact>
          <Fact label="State">{company.state}</Fact>
          <Fact label="Incorporated">{formatDate(company.incorporated)}</Fact>
          <Fact label="Paid-up capital">
            <span className="tabular-nums">
              {formatCapital(company.capital)}{' '}
              <span className="text-muted">({formatRupees(company.capital)})</span>
            </span>
          </Fact>
          <Fact label="Company type">
            {COMPANY_TYPES[type]},{' '}
            {listing === 'L' ? 'listed' : 'unlisted'}
          </Fact>
          <Fact label="Industry code">
            <span className="font-mono text-[0.9375rem]">{industry}</span>
          </Fact>
        </dl>

        <div className="mt-2 -ml-3">
          <CopyButton key={link} text={link} label="Copy link to this company" icon="link" />
        </div>

        {similar.length > 0 && (
          <section className="mt-8">
            <h3 className="text-lg font-semibold">Easy to confuse with</h3>
            <ul className="mt-1" aria-label="Easy to confuse with">
              {similar.map(({ company: other, relation }) => (
                <li key={other.cin} className="border-b border-line last:border-0">
                  <button
                    type="button"
                    onClick={() => onOpen(other.cin)}
                    className="group -mx-3 w-[calc(100%+1.5rem)] rounded-lg px-3 py-4 text-left transition-colors duration-150 hover:bg-mist motion-reduce:transition-none"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="font-medium group-hover:text-accent-strong">{other.name}</span>
                      <StatusPill status={other.status} />
                    </span>
                    <span className="mt-0.5 block text-muted">{relation}</span>
                    <span className="mt-1 block">
                      <CinText cin={other.cin} />
                    </span>
                    <span className="mt-0.5 flex flex-wrap gap-x-5 text-muted">
                      <span>{other.state}</span>
                      <span>{formatDate(other.incorporated)}</span>
                      <span className="tabular-nums">{formatCapital(other.capital)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </dialog>
  )
}
