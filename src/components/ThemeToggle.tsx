import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../theme/useTheme'

/** A push button that stays pressed in while the dark theme is on. */
export function ThemeToggle() {
  const [theme, toggle] = useTheme()
  const dark = theme === 'dark'
  const icon = 'absolute size-5 transition-[opacity,rotate,scale] duration-200 motion-reduce:transition-none'
  return (
    <button
      type="button"
      // The name stays the same and aria-pressed carries the state, so it is read out
      // as "Dark theme, pressed" rather than changing meaning halfway.
      aria-label="Dark theme"
      aria-pressed={dark}
      title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={toggle}
      className={`relative grid size-11 shrink-0 place-items-center rounded-full border transition-[translate,box-shadow] duration-100 active:translate-y-px active:shadow-pressed motion-reduce:transition-none ${
        dark
          ? 'border-accent/40 bg-accent-tint text-accent-strong shadow-pressed'
          : 'border-line bg-raised text-muted shadow-soft hover:text-ink'
      }`}
    >
      <Sun aria-hidden className={`${icon} ${dark ? 'scale-50 rotate-90 opacity-0' : ''}`} />
      <Moon aria-hidden className={`${icon} ${dark ? '' : 'scale-50 -rotate-90 opacity-0'}`} />
    </button>
  )
}
