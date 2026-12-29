import { useCallback, useEffect, useRef, useState } from 'react'
import { readUrl, writeUrl, type UrlState } from './urlState'

const TYPING_PAUSE_MS = 300

/** Marks a history entry that this page added for the details panel. */
const PANEL_ENTRY = { panel: true }
const isPanelEntry = () => (window.history.state as typeof PANEL_ENTRY | null)?.panel === true

/**
 * App state that lives in the address bar.
 *
 * - 'push' adds a history entry, so Back undoes a filter or closes the details.
 * - 'replace' changes the current entry.
 * - 'typing' waits for a pause, then replaces. Safari throws if history changes
 *   more than 100 times in 30 seconds, and Back should not replay letters.
 */
export function useUrlState() {
  const [state, setState] = useState<UrlState>(() => readUrl(window.location.search))
  const latest = useRef(state)
  const timer = useRef<number | undefined>(undefined)
  /** Writes typing that the address does not show yet. */
  const pending = useRef<(() => void) | null>(null)

  const update = useCallback((patch: Partial<UrlState>, mode: 'push' | 'replace' | 'typing' = 'push') => {
    const next = { ...latest.current, ...patch }
    latest.current = next
    setState(next)

    window.clearTimeout(timer.current)
    // Record the search first, or Back from what is being pushed would lose it.
    if (mode === 'push') pending.current?.()
    pending.current = null
    const write = () => {
      pending.current = null
      const { pathname, search } = window.location
      const url = writeUrl(next)
      if (url === search) return
      if (mode === 'push') {
        window.history.pushState(next.company ? PANEL_ENTRY : null, '', pathname + url)
      } else window.history.replaceState(window.history.state, '', pathname + url)
    }
    if (mode === 'typing') {
      pending.current = write
      timer.current = window.setTimeout(write, TYPING_PAUSE_MS)
    } else write()
  }, [])

  /** The panel takes one history entry, however many companies are viewed in it. */
  const openCompany = useCallback(
    (cin: string) => update({ company: cin }, latest.current.company ? 'replace' : 'push'),
    [update],
  )

  /**
   * Steps back over the panel's own entry, so nothing is left for Back to reopen.
   * A direct link has no such entry, and Back would leave the site, so there the
   * company is dropped from the address instead.
   */
  const closeCompany = useCallback(() => {
    if (!latest.current.company) return // closed twice in a hurry
    if (!isPanelEntry()) return update({ company: null }, 'replace')
    latest.current = { ...latest.current, company: null }
    setState(latest.current) // at once, without waiting for the browser to step back
    window.history.back()
  }, [update])

  useEffect(() => {
    const onPopState = () => {
      window.clearTimeout(timer.current)
      pending.current = null
      const next = readUrl(window.location.search)
      // Closing the panel has already shown this view, so there is nothing to redo.
      if (writeUrl(next) === writeUrl(latest.current)) return
      latest.current = next
      setState(next)
    }
    window.addEventListener('popstate', onPopState)
    return () => {
      window.removeEventListener('popstate', onPopState)
      window.clearTimeout(timer.current)
    }
  }, [])

  return { state, update, openCompany, closeCompany }
}
