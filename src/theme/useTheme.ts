import { useCallback, useEffect, useState } from 'react'
import { applyTheme, currentTheme, saveTheme, type Theme } from './theme'

const FADE_MS = 250

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(currentTheme)

  useEffect(() => applyTheme(theme), [theme])

  // Follow the system until the visitor chooses, and follow their choice in other tabs.
  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => setTheme(currentTheme())
    system.addEventListener('change', sync)
    window.addEventListener('storage', sync)
    return () => {
      system.removeEventListener('change', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const toggle = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark'
    const { classList } = document.documentElement
    classList.add('theme-fade')
    window.setTimeout(() => classList.remove('theme-fade'), FADE_MS)
    saveTheme(next)
    setTheme(next)
  }, [theme])

  return [theme, toggle] as const
}
