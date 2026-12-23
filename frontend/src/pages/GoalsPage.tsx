import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button, Card, Empty, Field, IconButton, Input, Page, PageHeader, ProgressBar, SectionTitle, Select } from '@/components/ui'
import { api } from '@/lib/api'
import { formatNumber } from '@/lib/utils'

type Goal = {
  id: number
  type: string
  name: string
  start_value: number | null
  current_value: number | null
  target_value: number | null
  unit: string | null
  status: string
  progress_pct: number | null
}

const types = [
  ['weight', 'Weight'],
  ['body_measurement', 'Body measurement'],
  ['workout_frequency', 'Workout frequency'],
  ['strength', 'Strength'],
  ['cardio', 'Cardio'],
  ['nutrition', 'Nutrition'],
  ['custom', 'Custom'],
] as const

export function GoalsPage() {
  const qc = useQueryClient()
  const { data = [] } = useQuery({ queryKey: ['goals'], queryFn: () => api.get<Goal[]>('/api/goals') })
  const [form, setForm] = useState({ type: 'weight', name: '', start_value: '', target_value: '', unit: 'lb' })

  return (
    <Page>
      <PageHeader title="Goals" />
      <div className="grid gap-4 md:grid-cols-[1.2fr_1fr] lg:grid-cols-[1.5fr_1fr] md:items-start">
        <div className="space-y-4">
          {data.length === 0 && (
            <Card>
              <Empty>Pick one number you want to move. Your first goal will show here and on Today.</Empty>
            </Card>
          )}
          {data.map((g) => {
            const pct = Math.min(100, Math.max(0, g.progress_pct || 0))
            return (
              <Card key={g.id}>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="pt-2 text-[15px] font-semibold tracking-[-0.01em]">{g.name}</h2>
                  <IconButton
                    label={`Delete ${g.name}`}
                    className="-mr-2 hover:text-danger"
                    onClick={() => void api.del(`/api/goals/${g.id}`).then(() => qc.invalidateQueries({ queryKey: ['goals'] }))}
                  >
                    <Trash2 size={17} />
                  </IconButton>
                </div>
                <div className="mt-2 mb-4 flex items-end justify-between gap-4">
                  <div className="flex items-baseline gap-1.5">
                    <span className="numeral text-4xl">{formatNumber(g.current_value)}</span>
                    <span className="tabular text-sm text-muted">/ {formatNumber(g.target_value)} {g.unit}</span>
                  </div>
                  <span className="tabular text-sm font-medium">{Math.round(pct)}%</span>
                </div>
                <ProgressBar label={g.name} percent={pct} />
              </Card>
            )
          })}
        </div>
        <Card>
          <SectionTitle>New goal</SectionTitle>
          <div className="space-y-3">
            <Field label="Type">
              <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {types.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </Select>
            </Field>
            <Field label="Name">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Bench press 225 lb" />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Start"><Input inputMode="decimal" value={form.start_value} onChange={(e) => setForm({ ...form, start_value: e.target.value })} /></Field>
              <Field label="Target"><Input inputMode="decimal" value={form.target_value} onChange={(e) => setForm({ ...form, target_value: e.target.value })} /></Field>
              <Field label="Unit"><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></Field>
            </div>
            <Button
              className="w-full"
              onClick={() => void api.post('/api/goals', {
                type: form.type, name: form.name, start_value: Number(form.start_value) || null, current_value: Number(form.start_value) || null, target_value: Number(form.target_value) || null, unit: form.unit,
              }).then(() => qc.invalidateQueries({ queryKey: ['goals'] }))}
            >
              Add goal
            </Button>
          </div>
        </Card>
      </div>
    </Page>
  )
}
