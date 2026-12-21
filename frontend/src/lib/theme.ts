import { useSyncExternalStore } from 'react'

export type ThemePreference = 'dark' | 'light' | 'system'

// index.html applies the same key before first paint. Keep the two in step.
const THEME_KEY = 'ft_theme'
const CANVAS = { dark: '#08090a', light: '#f3f5f9' }
const listeners = new Set<() => void>()

function systemQuery() {
  return typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: light)') : null
}

export function getThemePreference(): ThemePreference {
  const raw = localStorage.getItem(THEME_KEY)
  return raw === 'light' || raw === 'system' ? raw : 'dark'
}

export function resolveTheme(preference: ThemePreference): 'dark' | 'light' {
  if (preference !== 'system') return preference
  return systemQuery()?.matches ? 'light' : 'dark'
}

export function applyTheme() {
  const theme = resolveTheme(getThemePreference())
  document.documentElement.classList.toggle('light', theme === 'light')
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', CANVAS[theme])
}

export function setThemePreference(preference: ThemePreference) {
  localStorage.setItem(THEME_KEY, preference)
  applyTheme()
  listeners.forEach((notify) => notify())
}

export function watchSystemTheme() {
  systemQuery()?.addEventListener('change', applyTheme)
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export function useThemePreference() {
  return useSyncExternalStore(subscribe, getThemePreference)
}
