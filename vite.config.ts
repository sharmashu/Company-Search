import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { parseCompanies } from './src/data/parseCompanies.ts'

/**
 * Turns `import companies from '…/companies.csv'` into typed JSON at build time.
 * PapaParse never reaches the browser, and a malformed row fails the build
 * instead of failing in front of a visitor.
 */
function companiesCsv(): Plugin {
  return {
    name: 'companies-csv',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith('.csv')) return null
      this.addWatchFile(id)
      const companies = parseCompanies(readFileSync(id, 'utf8'))
      return { code: `export default ${JSON.stringify(companies)}`, map: null }
    },
  }
}

export default defineConfig({
  plugins: [companiesCsv(), react(), tailwindcss()],
  test: { environment: 'node', testTimeout: 30_000, include: ['src/**/*.test.{ts,tsx}'] },
})
