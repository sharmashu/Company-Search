const LAKH = 100_000
const CRORE = 10_000_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

/** 14200000 → "₹1,42,00,000" */
export const formatRupees = (amount: number) => `₹${rupees.format(amount)}`

/** 14200000 → "₹1.42 Cr", 1500000 → "₹15.00 L", 50000 → "₹50,000" */
export function formatCapital(amount: number): string {
  // 99,99,999 would round to "₹100.00 L", so compare the rounded figure.
  if (amount >= CRORE || Number((amount / LAKH).toFixed(2)) >= 100) {
    return `₹${(amount / CRORE).toFixed(2)} Cr`
  }
  if (amount >= LAKH) return `₹${(amount / LAKH).toFixed(2)} L`
  return formatRupees(amount)
}

/** "2023-07-22" → "22 Jul 2023". Splits the string, so no time zone is involved. */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-')
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`
}

export const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString('en-IN')} ${count === 1 ? one : many}`
