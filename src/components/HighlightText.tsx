import { Fragment } from 'react'
import { getMatchRanges, type MatchRange } from '../search/highlight'

/**
 * Text with some parts marked. It only ever slices the original string into plain
 * text, so nothing in a name or a search can turn into markup.
 */
export function MarkedText({ text, ranges }: { text: string; ranges: MatchRange[] }) {
  if (ranges.length === 0) return text
  return (
    <>
      {ranges.map(([start, end], i) => (
        <Fragment key={start}>
          {text.slice(ranges[i - 1]?.[1] ?? 0, start)}
          {/* The negative margin cancels the padding, so marking never shifts the text. */}
          <mark className="-mx-0.5 rounded-sm bg-accent-tint box-decoration-clone px-0.5 text-accent-strong">
            {text.slice(start, end)}
          </mark>
        </Fragment>
      ))}
      {text.slice(ranges.at(-1)![1])}
    </>
  )
}

/** Marks the parts of `text` that literally match `query`. */
export function HighlightText({ text, query }: { text: string; query: string }) {
  return <MarkedText text={text} ranges={getMatchRanges(text, query)} />
}
