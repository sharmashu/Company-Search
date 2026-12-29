import Papa from 'papaparse'
import { STATES, STATUSES, type Company, type State, type Status } from './types.ts'

const COLUMNS = [
  'company_number',
  'name',
  'old_name',
  'state',
  'incorporated',
  'status',
  'paid_up_capital_inr',
] as const

type Row = Record<(typeof COLUMNS)[number], string>

const CIN = /^[LU]\d{5}[A-Z]{2}\d{4}(PTC|PLC)\d{6}$/

const tidy = (value: string | undefined) => (value ?? '').replace(/\s+/g, ' ').trim()

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/**
 * CSV text → typed companies. Throws with every problem listed, rather than
 * dropping rows silently, because this runs at build time.
 */
export function parseCompanies(csv: string): Company[] {
  const { data, errors, meta } = Papa.parse<Row>(csv.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  })

  const problems = errors.map((e) => `row ${(e.row ?? 0) + 2}: ${e.message}`)
  for (const column of COLUMNS) {
    if (!meta.fields?.includes(column)) problems.push(`missing column "${column}"`)
  }

  const seen = new Set<string>()
  const companies = data.map((row, index): Company => {
    const cin = tidy(row.company_number).toUpperCase()
    const name = tidy(row.name)
    const state = tidy(row.state)
    const status = tidy(row.status)
    const incorporated = tidy(row.incorporated)
    const capitalText = tidy(row.paid_up_capital_inr)
    const fail = (why: string) => problems.push(`row ${index + 2} (${cin || 'no CIN'}): ${why}`)

    if (!CIN.test(cin)) fail('company_number is not a valid CIN')
    if (seen.has(cin)) fail('duplicate company_number')
    seen.add(cin)
    if (!name) fail('name is blank')
    if (!(STATES as readonly string[]).includes(state)) fail(`unknown state "${state}"`)
    if (!(STATUSES as readonly string[]).includes(status)) fail(`unknown status "${status}"`)
    if (!isRealDate(incorporated)) fail(`bad date "${incorporated}"`)
    if (!/^\d+$/.test(capitalText)) fail(`bad paid_up_capital_inr "${capitalText}"`)

    return {
      cin,
      name,
      oldName: tidy(row.old_name) || null,
      state: state as State,
      incorporated,
      status: status as Status,
      capital: Number(capitalText),
    }
  })

  if (companies.length === 0) problems.push('no rows found')
  if (problems.length > 0) {
    throw new Error(`companies.csv has ${problems.length} problem(s):\n${problems.join('\n')}`)
  }
  return companies
}
