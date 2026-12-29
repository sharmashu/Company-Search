import type { Status } from '../data/types'

const COLORS: Record<Status, string> = {
  Active: 'bg-active-tint text-active',
  Amalgamated: 'bg-merged-tint text-merged',
  'Strike Off': 'bg-struck-tint text-struck',
  'Under Liquidation': 'bg-winding-tint text-winding',
}

export function StatusPill({ status }: { status: Status }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-sm leading-none font-medium whitespace-nowrap ${COLORS[status]}`}
    >
      {status}
    </span>
  )
}
