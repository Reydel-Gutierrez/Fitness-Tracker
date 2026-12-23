import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyTheme, getThemePreference, setThemePreference } from '@/lib/theme'

const root = document.documentElement

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('theme', () => {
  it('is dark until the person picks something else', () => {
    applyTheme()
    expect(getThemePreference()).toBe('dark')
    expect(root).toHaveClass('dark')
    expect(root).not.toHaveClass('light')
  })

  it('switches to light and remembers it', () => {
    setThemePreference('light')
    expect(root).toHaveClass('light')
    expect(root).not.toHaveClass('dark')
    expect(getThemePreference()).toBe('light')
  })

  it('follows the device when set to system', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    setThemePreference('system')
    expect(root).toHaveClass('light')
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    applyTheme()
    expect(root).toHaveClass('dark')
  })
})
