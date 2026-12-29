import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { companies } from './companies'
import { parseCompanies } from './parseCompanies'

// Read the file a second way, without PapaParse, so the parser is checked
// against something other than itself. No field in the file has a comma in it.
const lines = readFileSync('data/companies.csv', 'utf8').trim().split('\n')
const raw = lines.slice(1).map((line) => line.trim().split(','))

describe('1. Loading companies.csv', () => {
  it('loads all 600 rows, in order, with nothing dropped', () => {
    expect(raw).toHaveLength(600)
    expect(companies).toHaveLength(600)
    expect(companies.map((company) => company.cin)).toEqual(raw.map((fields) => fields[0]))
  })

  it('carries every field of every row through unchanged', () => {
    const rebuilt = companies.map((c) => [
      c.cin,
      c.name,
      c.oldName ?? '',
      c.state,
      c.incorporated,
      c.status,
      String(c.capital),
    ])
    expect(rebuilt).toEqual(raw)
  })

  it('stores the 510 blank old names as null and keeps the other 90', () => {
    expect(companies.filter((company) => company.oldName === null)).toHaveLength(510)
    expect(companies.filter((company) => company.oldName)).toHaveLength(90)
  })

  it('has a unique, well-formed CIN on every row', () => {
    expect(new Set(companies.map((company) => company.cin)).size).toBe(600)
    for (const { cin } of companies) expect(cin).toMatch(/^U\d{5}[A-Z]{2}\d{4}(PTC|PLC)\d{6}$/)
  })

  it('agrees with the year and company type written inside each CIN', () => {
    for (const { cin, incorporated, name } of companies) {
      expect(cin.slice(8, 12), cin).toBe(incorporated.slice(0, 4))
      expect(cin.slice(12, 15) === 'PTC', cin).toBe(name.includes('Private'))
    }
  })
})

describe('1. Refusing bad data at build time', () => {
  const HEADER = 'company_number,name,old_name,state,incorporated,status,paid_up_capital_inr'
  const ROW =
    'U63241UP2023PTC100000,Chandika Textiles Private Limited,,Uttar Pradesh,2023-07-22,Strike Off,14200000'

  it('copes with a BOM, Windows line endings, padding and blank lines', () => {
    const csv = `\uFEFF${HEADER}\r\n${ROW.replace('Chandika Textiles', ' Chandika  Textiles')}\r\n\r\n`
    expect(parseCompanies(csv)[0]?.name).toBe('Chandika Textiles Private Limited')
  })

  it.each([
    ['a duplicate CIN', `${ROW}\n${ROW}`, 'duplicate company_number'],
    ['a malformed CIN', ROW.replace('U63241', 'U6324'), 'not a valid CIN'],
    ['a blank name', ROW.replace('Chandika Textiles Private Limited', ''), 'name is blank'],
    ['an impossible date', ROW.replace('2023-07-22', '2023-02-30'), 'bad date'],
    ['an unknown state', ROW.replace('Uttar Pradesh', 'Atlantis'), 'unknown state'],
    ['an unknown status', ROW.replace('Strike Off', 'Dormant'), 'unknown status'],
    ['a missing capital', ROW.replace('14200000', ''), 'bad paid_up_capital_inr'],
    ['a short row', 'U63241UP2023PTC100000,Chandika Textiles', 'Too few fields'],
  ])('refuses %s instead of dropping the row', (_, rows, message) => {
    expect(() => parseCompanies(`${HEADER}\n${rows}`)).toThrow(message)
  })

  it('refuses a file with a missing column', () => {
    expect(() => parseCompanies(HEADER.replace(',status', ''))).toThrow('missing column "status"')
  })
})
