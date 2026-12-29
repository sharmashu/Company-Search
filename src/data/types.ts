export const STATES = [
  'Delhi',
  'Gujarat',
  'Karnataka',
  'Kerala',
  'Maharashtra',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'West Bengal',
] as const

export const STATUSES = ['Active', 'Amalgamated', 'Strike Off', 'Under Liquidation'] as const

export type State = (typeof STATES)[number]
export type Status = (typeof STATUSES)[number]

export interface Company {
  /** CIN. The only unique field: names repeat, even inside one state. */
  cin: string
  name: string
  oldName: string | null
  state: State
  /** YYYY-MM-DD, kept as a string so time zones can never shift the day. */
  incorporated: string
  status: Status
  /** Paid-up capital in whole rupees. */
  capital: number
}
