export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'theme'
const PAGE_COLOR: Record<Theme, string> = { light: '#ffffff', dark: '#10151b' }

const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark'

/** The visitor's own choice, or null on a first visit or when storage is blocked. */
function savedTheme(): Theme | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return isTheme(value) ? value : null
  } catch {
    return null
  }
}

export function saveTheme(theme: Theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Private windows can refuse storage. The theme still changes for this visit.
  }
}

const systemTheme = (): Theme =>
  window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

export const currentTheme = (): Theme => savedTheme() ?? systemTheme()

/** The same steps the script in index.html takes before the first paint. */
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAGE_COLOR[theme])
}
