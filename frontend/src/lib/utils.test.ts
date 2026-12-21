import { formatDate, formatSigned, withoutWeekday } from '@/lib/utils'

describe('formatting', () => {
  it('keeps API dates on the same calendar day', () => {
    expect(formatDate('2026-01-05', 'EEE, MMM d')).toBe('Mon, Jan 5')
    expect(formatDate(null)).toBe('—')
  })

  it('signs changes and never shows a signed zero', () => {
    expect(formatSigned(1.24)).toBe('+1.2')
    expect(formatSigned(-1.24)).toBe('-1.2')
    expect(formatSigned(-0.02)).toBe('0')
    expect(formatSigned(null)).toBe('—')
  })

  it('drops only a leading weekday from a workout name', () => {
    expect(withoutWeekday('Monday — Upper A')).toBe('Upper A')
    expect(withoutWeekday('Push — Heavy')).toBe('Push — Heavy')
  })
})
