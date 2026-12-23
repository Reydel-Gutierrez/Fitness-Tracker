import { elapsedSeconds, remainingSeconds } from '@/features/workouts/GymPage'

describe('rest timer', () => {
  it('uses timestamps so tab backgrounding does not drift', () => {
    const endsAt = 10_000
    expect(remainingSeconds(endsAt, 7_200)).toBe(3)
    expect(remainingSeconds(endsAt, 10_500)).toBe(0)
  })
})

describe('elapsed time', () => {
  it('reads API times without an offset as UTC', () => {
    const now = Date.parse('2026-01-01T10:05:00Z')
    expect(elapsedSeconds('2026-01-01T10:00:00', now)).toBe(300)
    expect(elapsedSeconds('2026-01-01T10:00:00+00:00', now)).toBe(300)
    expect(elapsedSeconds(null, now)).toBeNull()
  })
})
