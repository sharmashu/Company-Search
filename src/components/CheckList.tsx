interface Props<T extends string> {
  /** Names the group. Hidden when the button above already says it. */
  legend: string
  showLegend?: boolean
  options: readonly T[]
  labelOf?: (option: T) => string
  selected: T[]
  counts: Map<T, number>
  onChange: (selected: T[]) => void
}

/** Checkboxes with the number of companies each one would give. */
export function CheckList<T extends string>(props: Props<T>) {
  const { legend, showLegend, options, labelOf = String, selected, counts, onChange } = props
  return (
    <fieldset>
      <legend className={showLegend ? 'px-3 pt-2 pb-1 text-sm text-muted' : 'sr-only'}>{legend}</legend>
      {options.map((option) => (
        <label
          key={option}
          className="flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3 hover:bg-mist md:h-10"
        >
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={selected.includes(option)}
            onChange={(event) =>
              onChange(options.filter((o) => (o === option ? event.target.checked : selected.includes(o))))
            }
          />
          <span className="flex-1">{labelOf(option)}</span>
          <span className="text-sm text-muted tabular-nums">{counts.get(option) ?? 0}</span>
        </label>
      ))}
    </fieldset>
  )
}
