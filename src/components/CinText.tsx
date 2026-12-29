import { MarkedText } from './HighlightText'

/** A CIN in monospace. When only part of it was searched for, that part is marked. */
export function CinText({ cin, range }: { cin: string; range?: [number, number] | null }) {
  const partial = range && range[1] - range[0] < cin.length
  return (
    <span className="font-mono text-[0.9375rem] whitespace-nowrap">
      <MarkedText text={cin} ranges={partial ? [range] : []} />
    </span>
  )
}
