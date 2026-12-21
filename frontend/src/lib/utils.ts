import { format, isValid, parseISO } from 'date-fns'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatNumber(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 })
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds && seconds !== 0) return '—'
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rem = s % 60
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
  return `${m}:${String(rem).padStart(2, '0')}`
}

export function formatPace(secPerKm: number | null | undefined): string {
  if (!secPerKm) return '—'
  const m = Math.floor(secPerKm / 60)
  const s = Math.round(secPerKm % 60)
  return `${m}:${String(s).padStart(2, '0')} /km`
}

export function titleCase(value: string | null | undefined): string {
  if (!value) return ''
  return value
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const WEEKDAYS_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function programWorkoutTitle(workout: {
  name_override?: string | null
  template?: { name?: string | null } | null
}): string {
  return workout.template?.name || workout.name_override || 'Workout'
}

/** Formats an API date such as 2026-01-31 without shifting it across time zones. */
export function formatDate(value: string | null | undefined, pattern = 'EEE, MMM d'): string {
  if (!value) return '—'
  const parsed = parseISO(value)
  return isValid(parsed) ? format(parsed, pattern) : value
}

export function percentOf(value: number | null | undefined, target: number | null | undefined): number {
  if (!value || !target) return 0
  return Math.min(100, Math.max(0, (value / target) * 100))
}

/** A change with its sign, such as +0.4 or -1.2. Values that round to zero carry no sign. */
export function formatSigned(value: number | null | undefined, digits = 1): string {
  if (value == null) return '—'
  const rounded = Number(value.toFixed(digits))
  return rounded === 0 ? '0' : `${rounded > 0 ? '+' : ''}${formatNumber(rounded, digits)}`
}

/** Generated workouts are named "Monday — Upper A". Drop the day where the screen already shows it. */
export function withoutWeekday(name: string): string {
  const [first, ...rest] = name.split(' — ')
  return rest.length > 0 && WEEKDAYS_FULL.includes(first) ? rest.join(' — ') : name
}
