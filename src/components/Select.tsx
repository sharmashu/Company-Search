import { ChevronDown } from 'lucide-react'
import type { SelectHTMLAttributes } from 'react'

/** The system's own list, which is easiest to use on phones, in our frame. */
export function Select({ className = '', ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <select
        className="h-11 w-full appearance-none truncate rounded-lg border border-line bg-raised pr-9 pl-3.5 transition-colors duration-150 hover:bg-mist motion-reduce:transition-none"
        {...rest}
      />
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 opacity-60"
      />
    </div>
  )
}
