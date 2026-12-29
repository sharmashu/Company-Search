import type { ButtonHTMLAttributes } from 'react'

const LOOKS = {
  primary: 'bg-accent px-5 text-on-accent hover:bg-accent-strong',
  secondary: 'border border-line bg-raised px-5 hover:bg-mist',
  quiet: 'px-3 text-muted hover:bg-mist hover:text-ink',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  look: keyof typeof LOOKS
}

export function Button({ look, className = '', ...rest }: Props) {
  return (
    <button
      type="button"
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-[color,background-color,scale] duration-150 enabled:motion-safe:active:scale-[0.98] motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 ${LOOKS[look]} ${className}`}
      {...rest}
    />
  )
}
