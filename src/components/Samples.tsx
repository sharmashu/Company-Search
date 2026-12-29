import { SAMPLES } from '../samples'

export function Samples({ onPick }: { onPick: (query: string) => void }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Sample searches">
      {SAMPLES.map((query) => (
        <li key={query}>
          <button
            type="button"
            onClick={() => onPick(query)}
            className="h-11 rounded-full transition-[color,background-color,border-color,scale] duration-150 motion-safe:active:scale-[0.98] motion-reduce:transition-none border border-line px-4 hover:border-accent/40 hover:bg-accent-tint hover:text-accent-strong sm:h-9 sm:px-3.5"
          >
            {query}
          </button>
        </li>
      ))}
    </ul>
  )
}
