import type { ActiveFilter, Filters } from '../filters/filters'
import { Pill } from './Pill'

interface Props {
  active: ActiveFilter[]
  onFilters: (filters: Filters) => void
}

export function FilterPills({ active, onFilters }: Props) {
  return active.map(({ label, without }) => (
    <li key={label}>
      <Pill action={`Remove filter ${label}`} onRemove={() => onFilters(without)}>
        {label}
      </Pill>
    </li>
  ))
}
