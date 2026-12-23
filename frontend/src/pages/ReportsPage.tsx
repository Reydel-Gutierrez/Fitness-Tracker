import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Card, Disclosure, Field, Input, Loading, Metric, Page, PageHeader, SectionTitle, Segmented, Textarea } from '@/components/ui'
import { api } from '@/lib/api'
import { formatDate, formatDuration, formatNumber, formatSigned } from '@/lib/utils'
import { useAuth } from '@/hooks/useAuth'

type Report = {
  week_start: string
  week_end: string
  sentences: string[]
  body: Record<string, number | string | null>
  training: Record<string, number | null>
  strength: { name: string; e1rm: number; e1rm_prev: number | null }[]
  prs: string[]
  cardio: Record<string, number>
  nutrition: Record<string, number | null>
  goals: { name: string; current_value: number; target_value: number; unit: string }[]
}

const MEASUREMENTS = ['waist', 'chest', 'neck', 'hips', 'left_arm', 'right_arm', 'left_thigh', 'right_thigh', 'left_calf', 'right_calf']
const RATINGS = [
  { key: 'energy', label: 'Energy' },
  { key: 'sleep_quality', label: 'Sleep quality' },
  { key: 'stress', label: 'Stress' },
  { key: 'training_satisfaction', label: 'Training satisfaction' },
]
const SCALE = ['1', '2', '3', '4', '5'].map((n) => ({ id: n, label: n }))

function sentenceCase(key: string) {
  const text = key.replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function ReportsPage() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['report'], queryFn: () => api.get<Report>('/api/reports/weekly') })
  const [form, setForm] = useState<Record<string, string>>({})

  const { hash } = useLocation()
  const loaded = Boolean(data)

  // The report above the form changes height when it loads, so scroll once it is there.
  useEffect(() => {
    if (loaded && hash === '#check-in') document.getElementById('check-in')?.scrollIntoView()
  }, [loaded, hash])

  async function checkin() {
    await api.post('/api/checkins', {
      weight: form.weight ? Number(form.weight) : null,
      body_fat_pct: form.body_fat_pct ? Number(form.body_fat_pct) : null,
      waist: form.waist ? Number(form.waist) : null,
      chest: form.chest ? Number(form.chest) : null,
      neck: form.neck ? Number(form.neck) : null,
      left_arm: form.left_arm ? Number(form.left_arm) : null,
      right_arm: form.right_arm ? Number(form.right_arm) : null,
      hips: form.hips ? Number(form.hips) : null,
      left_thigh: form.left_thigh ? Number(form.left_thigh) : null,
      right_thigh: form.right_thigh ? Number(form.right_thigh) : null,
      left_calf: form.left_calf ? Number(form.left_calf) : null,
      right_calf: form.right_calf ? Number(form.right_calf) : null,
      energy: form.energy ? Number(form.energy) : null,
      sleep_quality: form.sleep_quality ? Number(form.sleep_quality) : null,
      stress: form.stress ? Number(form.stress) : null,
      training_satisfaction: form.training_satisfaction ? Number(form.training_satisfaction) : null,
      notes: form.notes || null,
    })
    void qc.invalidateQueries({ queryKey: ['report'] })
    void qc.invalidateQueries({ queryKey: ['body'] })
  }

  const input = (key: string, label: string) => (
    <Field key={key} label={label}>
      <Input inputMode="decimal" value={form[key] || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </Field>
  )
  const unit = profile?.weight_unit

  return (
    <Page className="max-w-6xl">
      <PageHeader title="Reports" eyebrow={data ? `${formatDate(data.week_start, 'MMM d')} to ${formatDate(data.week_end, 'MMM d')}` : undefined} />
      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr] md:items-start">
        {data ? (
          <div className="space-y-4">
            <Card className="sm:p-6">
              <SectionTitle>Your week</SectionTitle>
              <ul className="space-y-2.5 text-[15px] leading-relaxed text-ink-2">
                {[...new Set(data.sentences)].map((s) => <li key={s}>{s}</li>)}
              </ul>
            </Card>
            <Card className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:p-6 md:grid-cols-2 lg:grid-cols-3">
              <Metric label="Workouts" value={data.training.completed ?? 0} unit={data.training.scheduled ? `of ${data.training.scheduled}` : undefined} />
              <Metric
                label="Volume"
                value={formatNumber(data.training.volume, 0)}
                unit={unit}
                note={data.training.volume_change_pct != null ? `${formatSigned(data.training.volume_change_pct, 0)}% on last week` : undefined}
              />
              <Metric label="Sets" value={data.training.sets ?? 0} note={data.training.avg_rpe != null ? `Average RPE ${formatNumber(data.training.avg_rpe)}` : undefined} />
              <Metric
                label="Weight"
                value={formatNumber(data.body.weight as number)}
                unit={unit}
                note={data.body.weight_change != null ? `${formatSigned(data.body.weight_change as number)} ${unit} on last week` : undefined}
              />
              <Metric label="7-day average" value={formatNumber(data.body.avg_7d as number)} unit={data.body.avg_7d != null ? unit : undefined} />
              <Metric label="Waist change" value={formatSigned(data.body.waist_change as number)} unit={data.body.waist_change != null ? profile?.length_unit : undefined} />
            </Card>
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
              <Card>
                <SectionTitle>Cardio</SectionTitle>
                <Rows
                  rows={[
                    ['Sessions', data.cardio.sessions],
                    ['Time', formatDuration(data.cardio.duration_seconds)],
                    ['Distance', `${formatNumber(data.cardio.distance_m / 1000, 2)} km`],
                  ]}
                />
              </Card>
              <Card>
                <SectionTitle>Nutrition</SectionTitle>
                <Rows
                  rows={[
                    ['Average calories', formatNumber(data.nutrition.avg_calories, 0)],
                    ['Average protein', data.nutrition.avg_protein != null ? `${formatNumber(data.nutrition.avg_protein, 0)} g` : '—'],
                    ['Protein target hit', `${data.nutrition.days_protein_target} of ${data.nutrition.days_logged} days`],
                  ]}
                />
              </Card>
            </div>
            {data.prs?.length > 0 && (
              <Card>
                <SectionTitle>Strength</SectionTitle>
                <ul className="space-y-2 text-sm">{data.prs.map((p) => <li key={p}>{p}</li>)}</ul>
              </Card>
            )}
          </div>
        ) : (
          <Loading />
        )}

        <Card id="check-in" className="scroll-mt-6">
          <SectionTitle>Weekly check-in</SectionTitle>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {input('weight', `Weight (${unit})`)}
              {input('body_fat_pct', 'Body fat (%)')}
            </div>
            {RATINGS.map(({ key, label }) => (
              <Field key={key} group label={label}>
                <Segmented label={`${label}, 1 to 5`} options={SCALE} value={form[key] || null} onChange={(v) => setForm({ ...form, [key]: form[key] === v ? '' : v })} />
              </Field>
            ))}
            <Disclosure summary={`Measurements (${profile?.length_unit})`}>
              <div className="grid grid-cols-2 gap-3">{MEASUREMENTS.map((k) => input(k, sentenceCase(k)))}</div>
            </Disclosure>
            <Field label="Notes">
              <Textarea value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            <Button className="w-full" onClick={() => void checkin()}>Save check-in</Button>
          </div>
        </Card>
      </div>
    </Page>
  )
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
          <dt className="text-muted">{label}</dt>
          <dd className="tabular font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
