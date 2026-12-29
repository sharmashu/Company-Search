import companies from '../../data/companies.csv'
import { buildIndex } from '../search/buildIndex'

export { companies }
export const byCin = new Map(companies.map((company) => [company.cin, company]))

const years = companies.map((company) => Number(company.incorporated.slice(0, 4)))
/** First and last incorporation year in the file. */
export const YEAR_BOUNDS = { min: Math.min(...years), max: Math.max(...years) }

export const searchIndex = buildIndex(companies)
