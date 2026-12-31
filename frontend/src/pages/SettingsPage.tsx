import { useState } from 'react'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button, Card, Field, Page, PageHeader, SectionTitle, Select } from '@/components/ui'
import { ConnectorCard } from '@/features/connector/ConnectorCard'
import { useAuth } from '@/hooks/useAuth'
import { api, getToken } from '@/lib/api'
import { WEEKDAYS_FULL } from '@/lib/utils'

const EXPORTS = [
  ['Everything (JSON)', '/api/export/json', 'fitness.json'],
  ['Measurements (CSV)', '/api/export/measurements.csv', 'measurements.csv'],
  ['Sets (CSV)', '/api/export/sets.csv', 'sets.csv'],
  ['Nutrition (CSV)', '/api/export/nutrition.csv', 'nutrition.csv'],
  ['Sessions (CSV)', '/api/export/sessions.csv', 'sessions.csv'],
] as const

export function SettingsPage() {
  const { profile, refresh, logout } = useAuth()
  const [weightUnit, setWeightUnit] = useState(profile?.weight_unit || 'lb')
  const [lengthUnit, setLengthUnit] = useState(profile?.length_unit || 'in')
  const [checkin, setCheckin] = useState(profile?.checkin_weekday ?? 4)
  const [saved, setSaved] = useState(false)

  async function save() {
    await api.put('/api/profile', { weight_unit: weightUnit, length_unit: lengthUnit, checkin_weekday: checkin })
    await refresh()
    setSaved(true)
  }

  async function download(path: string, filename: string) {
    const res = await fetch(path, { headers: { Authorization: `Bearer ${getToken()}` } })
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Page className="max-w-2xl">
      <PageHeader title="Settings" />
      <div className="space-y-4">
        <Card>
          <SectionTitle>Theme</SectionTitle>
          <ThemeToggle />
        </Card>
        <Card>
          <SectionTitle>Units and check-in</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Weight">
              <Select value={weightUnit} onChange={(e) => { setWeightUnit(e.target.value); setSaved(false) }}>
                <option value="lb">Pounds (lb)</option>
                <option value="kg">Kilograms (kg)</option>
              </Select>
            </Field>
            <Field label="Length">
              <Select value={lengthUnit} onChange={(e) => { setLengthUnit(e.target.value); setSaved(false) }}>
                <option value="in">Inches</option>
                <option value="cm">Centimeters</option>
              </Select>
            </Field>
            <Field label="Check-in day">
              <Select value={checkin} onChange={(e) => { setCheckin(Number(e.target.value)); setSaved(false) }}>
                {WEEKDAYS_FULL.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </Select>
            </Field>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Button onClick={() => void save()}>Save</Button>
            {saved && <span role="status" className="text-sm text-muted">Saved</span>}
          </div>
        </Card>
        <ConnectorCard />
        <Card>
          <SectionTitle>Export your data</SectionTitle>
          <div className="grid gap-2 sm:grid-cols-2">
            {EXPORTS.map(([label, path, file]) => (
              <Button key={path} variant="secondary" onClick={() => void download(path, file)}>{label}</Button>
            ))}
          </div>
        </Card>
        <Card className="flex items-center justify-between gap-4">
          <div className="min-w-0 text-sm">
            <div className="truncate font-medium">{profile?.user.name}</div>
            <div className="truncate text-muted">{profile?.user.email}</div>
          </div>
          <Button variant="danger" onClick={logout}>Sign out</Button>
        </Card>
      </div>
    </Page>
  )
}
