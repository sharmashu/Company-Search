export const CIN_LENGTH = 21

export const COMPANY_TYPES = {
  PTC: 'Private limited',
  PLC: 'Public limited',
} as const

export type CompanyType = keyof typeof COMPANY_TYPES

/** The parts of a CIN not already in other columns. U 63241 UP 2023 PTC 100000 */
export const splitCin = (cin: string) => ({
  /** L = listed, U = unlisted */
  listing: cin.slice(0, 1),
  industry: cin.slice(1, 6),
  /** PTC = private limited, PLC = public limited */
  type: cin.slice(12, 15) as CompanyType,
})
