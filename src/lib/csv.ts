import type { Company } from '../data/types'

/** A spreadsheet runs a cell that starts with one of these as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/

/** One cell: formulas made harmless first, then quoted as RFC 4180 asks. */
export function csvCell(value: string | number | null): string {
  const text = String(value ?? '')
  const safe = FORMULA_START.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** Same columns as companies.csv, one line per company, in the order given. */
export function toCsv(companies: Company[]): string {
  const header = [
    'company_number',
    'name',
    'old_name',
    'state',
    'incorporated',
    'status',
    'paid_up_capital_inr',
  ]
  const rows = companies.map((c) => [
    c.cin,
    c.name,
    c.oldName,
    c.state,
    c.incorporated,
    c.status,
    c.capital,
  ])
  return [header, ...rows].map((row) => `${row.map(csvCell).join(',')}\r\n`).join('')
}

export function downloadCsv(companies: Company[], fileName: string) {
  const url = URL.createObjectURL(new Blob([toCsv(companies)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  // Some browsers start the download a moment after the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
