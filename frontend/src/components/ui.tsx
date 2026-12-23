import { cn } from '@/lib/utils'
import { ChevronDown, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'

const control =
  'w-full rounded-control border border-line-strong bg-bg-raised text-base text-ink outline-none transition-colors placeholder:text-faint focus:border-data sm:text-sm pointer-coarse:text-base'

/** `primary` is the one lime action on a screen. Use `solid` or `secondary` for everything else. */
export function Button({
  className,
  variant = 'primary',
  size = 'md',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'solid' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
}) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-control border border-transparent font-medium whitespace-nowrap transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
        size === 'sm' && 'h-9 px-3 text-[13px]',
        size === 'md' && 'h-11 px-4 text-sm',
        size === 'lg' && 'h-14 px-5 text-base font-semibold',
        variant === 'primary' && 'border-accent-edge bg-accent text-accent-ink hover:bg-accent-hover',
        variant === 'solid' && 'bg-ink text-bg hover:opacity-90',
        variant === 'secondary' && 'border-line-strong bg-bg-raised text-ink hover:bg-bg-overlay',
        variant === 'ghost' && 'text-muted hover:bg-bg-overlay hover:text-ink',
        variant === 'danger' && 'border-line-strong text-danger hover:bg-danger/10',
        className,
      )}
      {...props}
    />
  )
}

/** A square icon-only button. `label` names it for screen readers. */
export function IconButton({
  label,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'grid h-11 w-11 shrink-0 place-items-center rounded-control text-muted transition hover:bg-bg-overlay hover:text-ink disabled:pointer-events-none disabled:opacity-35',
        className,
      )}
      {...props}
    />
  )
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, 'tabular h-11 px-3', className)} {...props} />
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cn('relative block h-11', className)}>
      <select className={cn(control, 'h-full appearance-none truncate pr-9 pl-3')} {...props}>
        {children}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
    </span>
  )
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, 'min-h-24 px-3 py-2.5', className)} {...props} />
}

const labelClass = 'mb-1.5 block text-[13px] font-medium text-ink-2'

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn(labelClass, className)} {...props} />
}

/** Labels one control. Pass `group` when the children are a set of buttons. */
export function Field({ label, group = false, children }: { label: string; group?: boolean; children: ReactNode }) {
  if (group) {
    return (
      <div role="group" aria-label={label}>
        <span className={labelClass}>{label}</span>
        {children}
      </div>
    )
  }
  return (
    <label className="block min-w-0">
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  )
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('min-w-0 rounded-card border border-line bg-bg-raised p-4 sm:p-5', className)} {...props} />
}

export function Page({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mx-auto w-full max-w-5xl px-4 pt-6 pb-10 md:px-6 md:pt-8 lg:px-8 lg:pt-10', className)} {...props} />
}

export function PageHeader({ title, eyebrow, children }: { title: string; eyebrow?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-4">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h1 className="text-[2rem] leading-none font-semibold tracking-[-0.03em] text-balance">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 flex min-h-6 items-center justify-between gap-3', className)}>
      <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{children}</h2>
      {action}
    </div>
  )
}

/** One headline number: label, value, unit, and an optional line of context. */
export function Metric({ label, value, unit, note }: { label: string; value: ReactNode; unit?: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="eyebrow">{label}</div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="numeral text-[1.75rem]">{value}</span>
        {unit && value !== '—' && <span className="text-sm text-muted">{unit}</span>}
      </div>
      {note && <div className="mt-2 text-[13px] text-muted">{note}</div>}
    </div>
  )
}

/** Progress dial with the reading in the middle. */
export function Dial({ label, value, detail, percent }: { label: string; value: string; detail: string; percent: number }) {
  const r = 44
  const length = 2 * Math.PI * r
  const filled = (Math.min(100, Math.max(0, percent)) / 100) * length
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <div className="@container relative aspect-square w-full max-w-36">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-line)" strokeWidth="5" />
          {filled > 0 && (
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="var(--color-data)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={`${filled} ${length}`}
              className="transition-[stroke-dasharray] duration-500"
            />
          )}
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="numeral text-[clamp(1.125rem,24cqw,2rem)]">{value}</span>
        </div>
      </div>
      <div className="eyebrow mt-3 text-ink-2">{label}</div>
      <div className="tabular mt-0.5 text-xs text-muted">{detail}</div>
    </div>
  )
}

export function ProgressBar({ percent, label, className }: { percent: number; label: string; className?: string }) {
  const value = Math.min(100, Math.max(0, percent))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      className={cn('h-1.5 overflow-hidden rounded-full bg-line', className)}
    >
      <div className="h-full rounded-full bg-data transition-[width] duration-500" style={{ width: `${value}%` }} />
    </div>
  )
}

/** A single choice from a short list, such as a date range. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string
  options: readonly { id: T; label: string }[]
  value: T | null
  onChange: (id: T) => void
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('no-scrollbar flex gap-0.5 overflow-x-auto rounded-full border border-line bg-bg-raised p-1', className)}
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            'h-9 flex-1 rounded-full px-3 text-[13px] font-medium whitespace-nowrap text-muted transition hover:text-ink',
            value === option.id && 'bg-ink text-bg hover:text-bg',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export const RANGE_OPTIONS = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '3m', label: '3M' },
  { id: '6m', label: '6M' },
  { id: '1y', label: '1Y' },
  { id: 'all', label: 'All' },
] as const

/** An on/off pill for multi-select lists. */
export function Chip({ selected, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'inline-flex h-10 items-center rounded-full border border-line-strong bg-bg-raised px-4 text-sm text-ink-2 transition hover:bg-bg-overlay',
        selected && 'border-ink bg-ink text-bg hover:bg-ink',
        className,
      )}
      {...props}
    />
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center rounded bg-bg-overlay px-1.5 text-xs font-medium whitespace-nowrap text-muted',
        tone === 'good' && 'text-good',
        tone === 'warn' && 'text-warn',
      )}
    >
      {children}
    </span>
  )
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="py-2 text-sm leading-relaxed text-muted">
      <p>{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="grid min-h-[50svh] place-items-center">
      <span className="eyebrow animate-pulse">{label}</span>
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm text-danger">
      {children}
    </p>
  )
}

/** Extra fields that most entries leave empty. */
export function Disclosure({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="group rounded-control border border-line">
      <summary className="flex h-12 cursor-pointer list-none items-center justify-between px-3 text-sm font-medium text-ink-2 [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronDown size={16} className="text-muted transition group-open:rotate-180" />
      </summary>
      <div className="border-t border-line p-3">{children}</div>
    </details>
  )
}

/** Bottom sheet on phones, centered dialog on larger screens. */
export function Sheet({
  label,
  title,
  onClose,
  children,
  className,
}: {
  label?: string
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
}) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    const root = document.getElementById('root')
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current()
    }
    if (root) root.inert = true
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus()
    return () => {
      if (root) root.inert = false
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label || title}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'sheet-in flex max-h-[88svh] w-full max-w-lg flex-col rounded-t-card border border-line-strong bg-bg px-4 pt-3 pb-[max(1rem,var(--safe-bottom))] outline-none sm:rounded-card',
          className,
        )}
      >
        <div className="mb-2 flex shrink-0 items-center justify-between">
          <h2 className="text-lg font-semibold tracking-[-0.02em]">{title}</h2>
          <IconButton label="Close" onClick={onClose} className="-mr-2">
            <X size={20} />
          </IconButton>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
