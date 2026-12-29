import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { companies } from '../data/companies'
import { parseCompanies } from '../data/parseCompanies'
import type { Company } from '../data/types'
import { csvCell, toCsv } from './csv'

describe('RFC 4180 quoting', () => {
  it.each([
    ['plain text', 'Girnar Infra', 'Girnar Infra'],
    ['a comma', 'Girnar, Infra', '"Girnar, Infra"'],
    ['double quotes', 'The "Girnar" Co', '"The ""Girnar"" Co"'],
    ['only a quote', '"', '""""'],
    ['a line feed', 'Girnar\nInfra', '"Girnar\nInfra"'],
    ['a carriage return', 'Girnar\rInfra', '"Girnar\rInfra"'],
    ['a single quote', "Girnar's", "Girnar's"],
    ['an empty value', null, ''],
    ['a number', 14200000, '14200000'],
  ])('writes %s', (_, value, expected) => {
    expect(csvCell(value)).toBe(expected)
  })
})

describe('Formula injection', () => {
  it.each([
    ['=', '=1+1', "'=1+1"],
    ['+', '+91 98', "'+91 98"],
    ['-', '-5', "'-5"],
    ['@', '@SUM(A1)', "'@SUM(A1)"],
    ['a tab', '\t=1+1', "'\t=1+1"],
    ['a carriage return', '\r=1+1', '"\'\r=1+1"'],
  ])('puts a single quote before a cell starting with %s', (_, value, expected) => {
    expect(csvCell(value)).toBe(expected)
  })

  it('makes a formula safe and quotes it as well', () => {
    expect(csvCell('=HYPERLINK("http://x.test","Pay, now")')).toBe(
      '"\'=HYPERLINK(""http://x.test"",""Pay, now"")"',
    )
  })

  it('leaves the same characters alone further in', () => {
    expect(csvCell('A-1 Foods + Co = @home')).toBe('A-1 Foods + Co = @home')
  })
})

describe('The exported file', () => {
  it('reads back as the same 600 companies through our own loader', () => {
    expect(parseCompanies(toCsv(companies))).toEqual(companies)
  })

  it('ends every line with CRLF and starts with the original column names', () => {
    const text = toCsv(companies.slice(0, 2))
    expect(text.split('\r\n')).toHaveLength(4)
    expect(text.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
    expect(text).toMatch(/^company_number,name,old_name,state,incorporated,status,paid_up_capital_inr\r\n/)
  })

  it('keeps awkward names in one cell', () => {
    const awkward: Company = { ...companies[0]!, name: '=cmd|"/c calc"!A1, Foods\nLtd', oldName: '@old' }
    const { data } = Papa.parse<string[]>(toCsv([awkward]), { skipEmptyLines: true })
    expect(data).toHaveLength(2)
    expect(data[1]!.slice(1, 3)).toEqual([`'${awkward.name}`, "'@old"])
  })
})
