import { X } from 'lucide-react'
import type { ReactNode } from 'react'

interface Props {
  /** What pressing it does, for example "Remove filter Kerala". */
  action: string
  onRemove: () => void
  /** A note about how the search was read, rather than a filter someone chose. */
  quiet?: boolean
  children: ReactNode
}

/** Something that is narrowing the list, removed with one click. */
export function Pill({ action, onRemove, quiet = false, children }: Props) {
  return (
    <button
      type="button"
      aria-label={action}
      title={action}
      onClick={onRemove}
      className={`flex min-h-11 items-center gap-1.5 rounded-full border py-1.5 pr-3 pl-4 text-left transition-colors duration-150 hover:text-ink motion-reduce:transition-none sm:min-h-9 ${
        quiet
          ? 'border-line text-muted hover:bg-mist'
          : 'border-transparent bg-accent-tint text-accent-strong hover:bg-line'
      }`}
    >
      <span>{children}</span>
      <X aria-hidden className="size-4 shrink-0 opacity-70" />
    </button>
  )
}
