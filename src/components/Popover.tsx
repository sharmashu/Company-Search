import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

interface Props {
  /** Read out for the button when its text needs context, for example "State: 2 states". */
  label?: string
  /** Shown on the button. */
  text: ReactNode
  /** Tints the button while something inside it is chosen. */
  active: boolean
  /** Which edge the panel hangs from on narrow screens, so it stays on screen. */
  narrowEdge: 'left' | 'right'
  children: ReactNode
}

/** A button with a panel under it. Closes on Escape, an outside click, or tabbing away. */
export function Popover({ label, text, active, narrowEdge, children }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    // On the document, because the menu may be open with nothing in it focused: Safari
    // does not focus clicked buttons, and clicking blank space takes focus away.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div
      ref={root}
      className="relative min-w-0"
      onBlur={(event) => {
        if (event.relatedTarget && !root.current?.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
        className={`flex h-11 w-full items-center justify-between gap-2 rounded-lg border px-3.5 transition-colors duration-150 motion-reduce:transition-none ${
          active
            ? 'border-accent/30 bg-accent-tint font-medium text-accent-strong'
            : 'border-line bg-raised hover:bg-mist'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">{text}</span>
        <ChevronDown
          aria-hidden
          className={`size-4 shrink-0 opacity-60 transition-[rotate] duration-150 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div
          id={panelId}
          className={`absolute top-full z-20 mt-2 max-h-[min(70vh,34rem)] w-72 overflow-y-auto rounded-xl border border-line bg-raised p-1.5 shadow-float transition-[translate,opacity] duration-150 ease-out motion-reduce:transition-none starting:-translate-y-1 starting:opacity-0 ${
            narrowEdge === 'left' ? 'left-0' : 'right-0 md:right-auto md:left-0'
          }`}
        >
          {children}
        </div>
      )}
    </div>
  )
}
