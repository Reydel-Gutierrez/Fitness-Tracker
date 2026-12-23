import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button, Card, Dial, Empty, Field, IconButton, Input, Loading, Page, PageHeader, ProgressBar, SectionTitle, Segmented } from '@/components/ui'
import { api } from '@/lib/api'
import { formatDate, formatNumber, percentOf } from '@/lib/utils'

type Day = {
  date: string
  entries: { id: number; meal: string; name: string; calories: number; protein_g: number; carbs_g: number; fat_g: number }[]
  totals: { calories: number; protein_g: number; carbs_g: number; fat_g: number }
  target: { calories: number; protein_g: number; carbs_g: number; fat_g: number }
}

type Food = { id: number; name: string; calories: number; protein_g: number; carbs_g: number; fat_g: number; serving_description: string }

const MEALS = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
] as const

const MACROS = [
  { key: 'protein_g', label: 'Protein' },
  { key: 'carbs_g', label: 'Carbs' },
  { key: 'fat_g', label: 'Fat' },
] as const

export function NutritionPage() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['nutrition-day'], queryFn: () => api.get<Day>('/api/nutrition/day') })
  const { data: foods = [] } = useQuery({ queryKey: ['foods'], queryFn: () => api.get<Food[]>('/api/nutrition/foods') })
  const [meal, setMeal] = useState<string>('breakfast')
  const [name, setName] = useState('')
  const [cal, setCal] = useState('')
  const [pro, setPro] = useState('')
  const [carb, setCarb] = useState('')
  const [fat, setFat] = useState('')
  const [qty, setQty] = useState('1')
  const [targets, setTargets] = useState({ calories: '', protein_g: '', carbs_g: '', fat_g: '' })

  async function add() {
    await api.post('/api/nutrition/entries', {
      meal,
      name,
      quantity: Number(qty) || 1,
      calories: Number(cal) || 0,
      protein_g: Number(pro) || 0,
      carbs_g: Number(carb) || 0,
      fat_g: Number(fat) || 0,
    })
    setName(''); setCal(''); setPro(''); setCarb(''); setFat('')
    void qc.invalidateQueries({ queryKey: ['nutrition-day'] })
    void qc.invalidateQueries({ queryKey: ['foods'] })
  }

  useEffect(() => {
    if (data?.target) {
      setTargets({
        calories: String(data.target.calories),
        protein_g: String(data.target.protein_g),
        carbs_g: String(data.target.carbs_g),
        fat_g: String(data.target.fat_g),
      })
    }
  }, [data?.target])

  if (!data) return <Loading />
  const left = data.target.calories - data.totals.calories

  return (
    <Page>
      <PageHeader title="Nutrition" eyebrow={formatDate(data.date, 'EEEE, MMMM d')} />
      <Card className="mb-4 grid grid-cols-[8rem_1fr] items-center gap-6 sm:grid-cols-[10rem_1fr] sm:gap-10 sm:p-6">
        <Dial
          label="Calories"
          value={formatNumber(data.totals.calories, 0)}
          detail={left >= 0 ? `${formatNumber(left, 0)} left` : `${formatNumber(-left, 0)} over`}
          percent={percentOf(data.totals.calories, data.target.calories)}
        />
        <div className="space-y-5">
          {MACROS.map(({ key, label }) => (
            <div key={key}>
              <div className="mb-2 flex items-baseline justify-between gap-2 text-sm">
                <span className="text-ink-2">{label}</span>
                <span className="tabular text-[13px] whitespace-nowrap text-muted">
                  <span className="text-base font-semibold text-ink">{formatNumber(data.totals[key], 0)}</span> / {formatNumber(data.target[key], 0)} g
                </span>
              </div>
              <ProgressBar label={label} percent={percentOf(data.totals[key], data.target[key])} />
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <Card>
          <SectionTitle>Log food</SectionTitle>
          <Segmented label="Meal" options={MEALS} value={meal} onChange={setMeal} className="md:max-lg:[&>button]:px-1.5" />
          {foods.length > 0 && (
            <div className="mt-4">
              <div className="mb-2 text-[13px] text-muted">Tap a saved food to add one serving</div>
              <div className="flex flex-wrap gap-2">
                {foods.slice(0, 12).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className="inline-flex h-10 max-w-full items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-sm text-ink-2 transition hover:bg-bg-overlay"
                    onClick={() => void api.post('/api/nutrition/entries', { meal, food_id: f.id, quantity: 1 }).then(() => qc.invalidateQueries({ queryKey: ['nutrition-day'] }))}
                  >
                    <Plus size={14} className="shrink-0 text-muted" />
                    <span className="truncate">{f.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="mt-4 grid grid-cols-[1fr_5rem] gap-3">
            <Field label="Food"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Servings"><Input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2 md:grid-cols-2 lg:grid-cols-4">
            <Field label="Calories"><Input inputMode="decimal" value={cal} onChange={(e) => setCal(e.target.value)} /></Field>
            <Field label="Protein"><Input inputMode="decimal" value={pro} onChange={(e) => setPro(e.target.value)} /></Field>
            <Field label="Carbs"><Input inputMode="decimal" value={carb} onChange={(e) => setCarb(e.target.value)} /></Field>
            <Field label="Fat"><Input inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} /></Field>
          </div>
          <Button className="mt-4 w-full" onClick={() => void add()}>Log food</Button>
        </Card>

        <div className="space-y-4">
          <Card>
            <SectionTitle>Eaten today</SectionTitle>
            {data.entries.length === 0 && <Empty>Nothing logged yet today.</Empty>}
            <div className="space-y-5">
              {MEALS.map(({ id, label }) => {
                const entries = data.entries.filter((e) => e.meal === id)
                if (entries.length === 0) return null
                return (
                  <section key={id}>
                    <div className="flex justify-between border-b border-line pb-2 text-[13px] text-muted">
                      <h3 className="font-medium">{label}</h3>
                      <span className="tabular">{formatNumber(entries.reduce((sum, e) => sum + e.calories, 0), 0)} kcal</span>
                    </div>
                    <ul className="divide-y divide-line">
                      {entries.map((e) => (
                        <li key={e.id} className="flex min-h-13 items-center gap-3 text-sm">
                          <span className="min-w-0 flex-1 truncate">{e.name}</span>
                          <span className="tabular flex shrink-0 gap-3 text-right md:max-lg:flex-col md:max-lg:gap-0">
                            <span className="font-medium">{formatNumber(e.calories, 0)}</span>
                            <span className="text-muted md:max-lg:text-[13px]">{formatNumber(e.protein_g, 0)} g protein</span>
                          </span>
                          <IconButton
                            label={`Delete ${e.name}`}
                            className="-mr-3 hover:text-danger"
                            onClick={() => void api.del(`/api/nutrition/entries/${e.id}`).then(() => qc.invalidateQueries({ queryKey: ['nutrition-day'] }))}
                          >
                            <Trash2 size={16} />
                          </IconButton>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          </Card>
          <Card>
            <SectionTitle>Daily targets</SectionTitle>
            <div className="grid grid-cols-4 gap-2 md:grid-cols-2 lg:grid-cols-4">
              {([{ key: 'calories', label: 'Calories' }, ...MACROS] as const).map(({ key, label }) => (
                <Field key={key} label={label}>
                  <Input inputMode="decimal" value={targets[key]} onChange={(e) => setTargets({ ...targets, [key]: e.target.value })} />
                </Field>
              ))}
            </div>
            <p className="mt-3 text-[13px] text-muted">You set these. This is not medical nutrition advice.</p>
            <Button className="mt-3" variant="secondary" onClick={() => void api.put('/api/nutrition/target', {
              calories: Number(targets.calories), protein_g: Number(targets.protein_g), carbs_g: Number(targets.carbs_g), fat_g: Number(targets.fat_g),
            }).then(() => qc.invalidateQueries({ queryKey: ['nutrition-day'] }))}>Save targets</Button>
          </Card>
        </div>
      </div>
    </Page>
  )
}
