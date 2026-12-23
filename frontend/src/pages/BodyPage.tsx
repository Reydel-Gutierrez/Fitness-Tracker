import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { TrendChart } from '@/components/charts'
import { Button, Card, Disclosure, Empty, Field, Input, Metric, Page, PageHeader, SectionTitle, Textarea } from '@/components/ui'
import { api } from '@/lib/api'
import { formatDate, formatNumber, formatSigned } from '@/lib/utils'
import { useAuth } from '@/hooks/useAuth'

const mainFields = [
  ['weight', 'Weight'],
  ['body_fat_pct', 'Body fat'],
] as const

const lengthFields = [
  ['waist', 'Waist'],
  ['chest', 'Chest'],
  ['neck', 'Neck'],
  ['hips', 'Hips'],
  ['left_arm', 'Left arm'],
  ['right_arm', 'Right arm'],
  ['left_thigh', 'Left thigh'],
  ['right_thigh', 'Right thigh'],
  ['left_calf', 'Left calf'],
  ['right_calf', 'Right calf'],
] as const

export function BodyPage() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const { data: list = [] } = useQuery({ queryKey: ['body'], queryFn: () => api.get<Record<string, unknown>[]>('/api/body') })
  const { data: stats } = useQuery({ queryKey: ['body-stats'], queryFn: () => api.get<{ avg_7d: number | null; trend_30d: number | null; series: { date: string; weight: number }[] }>('/api/body/stats') })
  const [form, setForm] = useState<Record<string, string>>({})
  const unit = profile?.weight_unit

  async function save() {
    const payload: Record<string, number | string | null> = {}
    for (const [k] of [...mainFields, ...lengthFields]) {
      payload[k] = form[k] ? Number(form[k]) : null
    }
    payload.notes = form.notes || null
    await api.post('/api/body', payload)
    setForm({})
    void qc.invalidateQueries({ queryKey: ['body'] })
    void qc.invalidateQueries({ queryKey: ['body-stats'] })
  }

  const latest = list[0] as Record<string, number | null> | undefined
  const input = (k: string, label: string) => (
    <Field key={k} label={label}>
      <Input inputMode="decimal" value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </Field>
  )

  return (
    <Page>
      <PageHeader title="Body" />
      <div className="grid gap-4 md:grid-cols-[1.5fr_1fr]">
        <Card>
          <div className="mb-6 grid grid-cols-3 gap-4 md:max-lg:flex md:max-lg:justify-between">
            <Metric label="Current" value={formatNumber(latest?.weight)} unit={unit} />
            <Metric label="7-day avg" value={formatNumber(stats?.avg_7d)} unit={stats?.avg_7d != null ? unit : undefined} />
            <Metric label="30 days" value={formatSigned(stats?.trend_30d)} unit={stats?.trend_30d != null ? unit : undefined} />
          </div>
          {stats?.series?.length ? (
            <TrendChart data={stats.series} x="date" y="weight" label="Body weight by date" unit={unit} />
          ) : (
            <Empty>Save your first weight to start the trend.</Empty>
          )}
        </Card>

        <Card>
          <SectionTitle>New entry</SectionTitle>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              {input('weight', `Weight (${unit})`)}
              {input('body_fat_pct', 'Body fat (%)')}
            </div>
            <Disclosure summary={`Measurements (${profile?.length_unit})`}>
              <div className="grid grid-cols-2 gap-3">{lengthFields.map(([k, label]) => input(k, label))}</div>
            </Disclosure>
            <Field label="Notes">
              <Textarea className="min-h-20" value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            <Button className="w-full" onClick={() => void save()}>Save entry</Button>
          </div>
        </Card>
      </div>

      <SectionTitle className="mt-8">History</SectionTitle>
      {list.length === 0 ? (
        <Empty>Every entry you save is kept here.</Empty>
      ) : (
        <Card className="py-1 sm:py-1">
          <ul className="divide-y divide-line">
            {list.map((row) => {
              const change = (row.change as Record<string, number> | null)?.weight
              const fromStart = (row.change_from_start as Record<string, number> | null)?.weight
              return (
                <li key={String(row.id)} className="flex min-h-14 items-center justify-between gap-4 text-sm">
                  <div>
                    <div className="font-medium">{formatDate(String(row.measured_on), 'EEE, MMM d, yyyy')}</div>
                    {change != null && (
                      <div className="tabular text-[13px] text-muted">
                        {formatSigned(change)} since last, {formatSigned(fromStart)} since start
                      </div>
                    )}
                  </div>
                  <span className="tabular shrink-0">
                    <span className="font-semibold">{formatNumber(row.weight as number)}</span> <span className="text-muted">{unit}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </Page>
  )
}
