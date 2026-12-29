import { Check, Copy, Link, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { copyText } from '../lib/copyText'

const FEEDBACK_MS = 2000

interface Props {
  text: string
  /** What the button does, for example "Copy CIN". */
  label: string
  /** Shorter wording to show when space is tight. The full label is still read out. */
  shortLabel?: string
  /** Icon only, for rows. The label is still read out. */
  compact?: boolean
  icon?: 'copy' | 'link'
}

export function CopyButton({ text, label, shortLabel, compact = false, icon = 'copy' }: Props) {
  const [outcome, setOutcome] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (outcome === 'idle') return
    const timer = window.setTimeout(() => setOutcome('idle'), FEEDBACK_MS)
    return () => window.clearTimeout(timer)
  }, [outcome])

  const Icon = outcome === 'copied' ? Check : outcome === 'failed' ? X : icon === 'link' ? Link : Copy
  const feedback = outcome === 'copied' ? 'Copied' : outcome === 'failed' ? 'Could not copy' : ''
  const color =
    outcome === 'copied' ? 'text-active' : outcome === 'failed' ? 'text-struck' : 'text-muted'

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={async () => setOutcome((await copyText(text)) ? 'copied' : 'failed')}
      className={`relative inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 hover:bg-mist motion-reduce:transition-none hover:text-ink ${color} ${
        compact ? 'w-11 lg:h-9 lg:w-9' : 'px-2.5 sm:px-3'
      }`}
    >
      <Icon aria-hidden className="size-4" />
      {!compact && (
        <span aria-hidden className={shortLabel ? 'max-[359px]:hidden' : ''}>
          {feedback || (shortLabel ?? label)}
        </span>
      )}
      <span
        role="status"
        // In a row the word sits beside the icon, so nothing shifts when it appears.
        className={
          compact ? 'pointer-events-none absolute left-full text-sm whitespace-nowrap' : 'sr-only'
        }
      >
        {feedback}
      </span>
    </button>
  )
}
