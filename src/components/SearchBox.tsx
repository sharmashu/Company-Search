import { Search, X } from 'lucide-react'
import { useEffect, type RefObject } from 'react'
import { MAX_QUERY_LENGTH } from '../search/parseQuery'

interface Props {
  input: RefObject<HTMLInputElement | null>
  value: string
  wasCut: boolean
  onChange: (raw: string) => void
}

export function SearchBox({ input, value, wasCut, onChange }: Props) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      const typing = target.closest('input:not([type="checkbox"]), textarea, select, dialog') !== null
      if (event.key !== '/' || typing || event.ctrlKey || event.metaKey || event.altKey) return
      event.preventDefault()
      input.current?.focus()
      input.current?.select()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [input])

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        input.current?.blur() // hides the phone keyboard so results are visible
      }}
    >
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted"
        />
        <input
          ref={input}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="Company name, old name or CIN"
          aria-describedby={wasCut ? 'query-note' : undefined}
          aria-keyshortcuts="/"
          placeholder="Name, old name or CIN"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && value) {
              event.preventDefault()
              onChange('')
            }
          }}
          className="h-14 w-full rounded-xl border border-line bg-raised pr-14 pl-12 text-lg shadow-soft transition-[border-color,box-shadow] duration-200 ease-out hover:shadow-lift motion-reduce:transition-none placeholder:text-muted hover:border-muted/40 focus-visible:border-accent focus-visible:outline-3 focus-visible:outline-offset-0 focus-visible:outline-accent/20"
        />
        {value ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              onChange('')
              input.current?.focus()
            }}
            className="absolute top-1.5 right-1.5 grid size-11 place-items-center rounded-lg text-muted hover:bg-mist hover:text-ink"
          >
            <X aria-hidden className="size-5" />
          </button>
        ) : (
          <kbd
            aria-hidden
            title="Press / to search"
            className="pointer-events-none absolute top-1/2 right-4 hidden size-7 -translate-y-1/2 place-items-center rounded-md bg-mist font-sans text-sm text-muted lg:grid"
          >
            /
          </kbd>
        )}
      </div>
      {wasCut && (
        <p id="query-note" role="status" className="mt-2 text-muted">
          Searches stop at {MAX_QUERY_LENGTH} characters, so the rest was left out. A name or CIN is enough.
        </p>
      )}
    </form>
  )
}
