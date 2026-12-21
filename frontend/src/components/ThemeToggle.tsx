import { Segmented } from '@/components/ui'
import { setThemePreference, useThemePreference } from '@/lib/theme'

const OPTIONS = [
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'system', label: 'System' },
] as const

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useThemePreference()
  return <Segmented label="Theme" options={OPTIONS} value={theme} onChange={setThemePreference} className={className} />
}
