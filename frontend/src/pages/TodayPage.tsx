import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { addDays, format, startOfWeek } from 'date-fns'
import { Check, ChevronRight, Play } from 'lucide-react'
import { Button, Card, Dial, Empty, Loading, Metric, Page, PageHeader, SectionTitle } from '@/components/ui'
import { api } from '@/lib/api'
import { cn, formatDate, formatNumber, percentOf, titleCase, withoutWeekday } from '@/lib/utils'
import { useAuth } from '@/hooks/useAuth'
import { ExercisePicker } from '@/features/exercises/ExercisePicker'
import { ExerciseImage } from '@/features/exercises/ExerciseImage'
import type { CalendarItem, TemplateExercise } from '@/types'
import { useState } from 'react'

type TodayData = {
  date: string
  is_rest_day: boolean
  planned_workout: { template_id: number; program_id: number | null; name_override: string | null; location: string | null; template: { name: string; notes: string | null; exercises: TemplateExercise[]; estimated_duration_minutes: number | null } | null } | null
  existing_sessions: { id: number; name: string; status: string; source: string }[]
  active_session: { id: number; name: string; scheduled_date: string } | null
  nutrition: { totals: { calories: number; protein_g: number }; target: { calories: number; protein_g: number } }
  body: { weight: number | null } | null
  avg_7d: number | null
  goals: { id: number; name: string; current_value: number | null; target_value: number | null; unit: string | null }[]
  is_checkin_day: boolean
  weight_unit: string
}

export function TodayPage() {
  const nav = useNavigate()
  const { profile } = useAuth()
  const { data } = useQuery({ queryKey: ['today'], queryFn: () => api.get<TodayData>('/api/analytics/today'), refetchOnWindowFocus: true })
  const [quick, setQuick] = useState(false)
  const [quickIds, setQuickIds] = useState<number[]>([])

  if (!data) return <Loading />
  const plannedName = data.planned_workout?.template?.name || data.planned_workout?.name_override
  const exercises = data.planned_workout?.template?.exercises || []
  const minutes = data.planned_workout?.template?.estimated_duration_minutes
  const startedToday = data.existing_sessions.find((s) => s.status === 'in_progress')
  // A workout left open on an earlier day must not hide today's plan.
  const leftOpen = !startedToday && data.planned_workout ? data.active_session : null
  const inProgress = startedToday || (leftOpen ? null : data.active_session)
  const { totals, target } = data.nutrition

  async function startPlanned() {
    if (!data?.planned_workout) return
    const session = await api.post<{ id: number }>('/api/sessions', {
      template_id: data.planned_workout.template_id,
      program_id: data.planned_workout.program_id,
      source: 'scheduled',
    })
    nav(`/gym/${session.id}`)
  }

  async function startQuick(name: string, ids: number[]) {
    const session = await api.post<{ id: number }>('/api/sessions', { name, source: 'quick', exercise_ids: ids })
    nav(`/gym/${session.id}`)
  }

  return (
    <Page className="max-w-4xl">
      <PageHeader title="Today" eyebrow={formatDate(data.date, 'EEEE, MMMM d')} />
      <WeekStrip today={data.date} />

      {data.is_checkin_day && (
        <Link
          to="/reports#check-in"
          className="mb-4 flex h-12 items-center justify-between rounded-card border border-line bg-bg-raised px-4 text-sm font-medium hover:bg-bg-overlay"
        >
          Your weekly check-in is due
          <ChevronRight size={18} className="text-muted" />
        </Link>
      )}

      {leftOpen && (
        <Link
          to={`/gym/${leftOpen.id}`}
          className="mb-4 flex min-h-12 items-center justify-between gap-3 rounded-card border border-line bg-bg-raised px-4 text-sm font-medium hover:bg-bg-overlay"
        >
          <span className="min-w-0 truncate">Not finished: {leftOpen.name}, {formatDate(leftOpen.scheduled_date)}</span>
          <ChevronRight size={18} className="shrink-0 text-muted" />
        </Link>
      )}

      <div className="grid gap-4 md:grid-cols-[1.25fr_1fr]">
        <Card className="flex flex-col p-5 sm:p-6">
          {inProgress ? (
            <>
              <div className="eyebrow">In progress</div>
              <h2 className="mt-2 text-[1.75rem] leading-tight font-semibold tracking-[-0.03em]">Pick up where you left off</h2>
              <Button className="mt-6 w-full md:mt-auto" size="lg" onClick={() => nav(`/gym/${inProgress.id}`)}>
                <Play size={18} fill="currentColor" /> Resume workout
              </Button>
            </>
          ) : data.is_rest_day ? (
            <>
              <div className="eyebrow">Rest day</div>
              <h2 className="mt-2 text-[1.75rem] leading-tight font-semibold tracking-[-0.03em]">Nothing planned. Recover well.</h2>
              <p className="mt-2 text-sm text-muted">If you want to move, start something light.</p>
              <div className="mt-6 grid grid-cols-2 gap-2 md:mt-auto md:pt-6">
                <Button variant="secondary" onClick={() => void startQuick('Run', [])}>Run</Button>
                <Button variant="secondary" onClick={() => void startQuick('Peloton', [])}>Peloton</Button>
                <Button size="lg" className="col-span-2" onClick={() => setQuick(true)}>Create quick workout</Button>
              </div>
            </>
          ) : (
            <>
              <div className="eyebrow">Today's workout</div>
              <h2 className="mt-2 text-[2rem] leading-[1.05] font-semibold tracking-[-0.035em] text-balance">{withoutWeekday(plannedName || 'Workout')}</h2>
              <p className="tabular mt-2 text-sm text-muted">
                {exercises.length} exercises · {minutes || '—'} min
                {data.planned_workout?.location && ` · ${titleCase(data.planned_workout.location)}`}
              </p>
              {data.planned_workout?.template?.notes && (
                <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-ink-2">{data.planned_workout.template.notes}</p>
              )}
              <ul className="my-5 divide-y divide-line border-y border-line">
                {exercises.slice(0, 4).map((ex, i) => (
                  <li key={ex.id ?? i} className="flex items-center gap-3 py-2.5">
                    <ExerciseImage src={ex.exercise?.thumbnail} alt="" size={40} className="h-10 w-10 shrink-0 rounded-control" />
                    <span className="min-w-0 flex-1 truncate text-sm">{ex.exercise?.name}</span>
                    <span className="tabular text-[13px] text-muted">
                      {ex.sets.length} {ex.sets.length === 1 ? 'set' : 'sets'}
                    </span>
                  </li>
                ))}
                {exercises.length > 4 && <li className="py-2.5 text-[13px] text-muted">{exercises.length - 4} more</li>}
              </ul>
              <Button className="mt-auto w-full" size="lg" onClick={() => void startPlanned()}>
                <Play size={18} fill="currentColor" /> Start workout
              </Button>
            </>
          )}
        </Card>

        <div className="grid content-start gap-4">
          <Card>
            <SectionTitle action={<Link to="/nutrition" className="text-[13px] text-muted hover:text-ink">Log food</Link>}>Fuel</SectionTitle>
            <div className="grid grid-cols-2 gap-6 px-2">
              <Dial
                label="Calories"
                value={formatNumber(totals.calories, 0)}
                detail={`of ${formatNumber(target.calories, 0)}`}
                percent={percentOf(totals.calories, target.calories)}
              />
              <Dial
                label="Protein"
                value={formatNumber(totals.protein_g, 0)}
                detail={`of ${formatNumber(target.protein_g, 0)} g`}
                percent={percentOf(totals.protein_g, target.protein_g)}
              />
            </div>
          </Card>
          <Card>
            <Metric
              label="Body weight"
              value={formatNumber(data.body?.weight)}
              unit={profile?.weight_unit}
              note={data.avg_7d != null ? `7-day average ${formatNumber(data.avg_7d)} ${data.weight_unit}` : undefined}
            />
          </Card>
        </div>

        <Card className="md:col-span-2">
          <SectionTitle action={<Link to="/goals" className="text-[13px] text-muted hover:text-ink">All goals</Link>}>Goals</SectionTitle>
          {data.goals.length === 0 ? (
            <Empty>Set a goal and it will show here every day.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {data.goals.slice(0, 3).map((g) => (
                <li key={g.id} className="flex items-baseline justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0">
                  <span className="min-w-0 truncate">{g.name}</span>
                  <span className="tabular shrink-0 text-muted">
                    <span className="font-medium text-ink">{formatNumber(g.current_value)}</span> / {formatNumber(g.target_value)} {g.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {quick && (
        <ExercisePicker
          onClose={() => setQuick(false)}
          onSelect={(id) => {
            setQuickIds([...quickIds, id])
            void startQuick('Quick Workout', [...quickIds, id])
            setQuick(false)
          }}
        />
      )}
    </Page>
  )
}

/** Monday to Sunday at a glance: done, planned, or rest. */
function WeekStrip({ today }: { today: string }) {
  const monday = startOfWeek(new Date(`${today}T00:00:00`), { weekStartsOn: 1 })
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const start = format(days[0], 'yyyy-MM-dd')
  const end = format(days[6], 'yyyy-MM-dd')
  const { data: items = [] } = useQuery({
    queryKey: ['calendar', start, end],
    queryFn: () => api.get<CalendarItem[]>(`/api/sessions/calendar?start=${start}&end=${end}`),
    refetchOnWindowFocus: true,
  })
  const planned = items.filter((i) => i.status !== 'cancelled')
  const done = planned.filter((i) => i.status === 'completed').length

  return (
    <section aria-label="This week" className="mb-6">
      <div className="mb-3 flex items-baseline justify-between text-[13px]">
        <span className="font-medium">This week</span>
        {planned.length > 0 && <span className="tabular text-muted">{done} of {planned.length} done</span>}
      </div>
      <ol className="grid grid-cols-7 gap-1.5">
        {days.map((day) => {
          const key = format(day, 'yyyy-MM-dd')
          const dayItems = planned.filter((i) => i.date === key)
          const isDone = dayItems.some((i) => i.status === 'completed')
          const state = isDone ? 'done' : dayItems.length === 0 ? 'rest' : key < today ? 'missed' : 'planned'
          return (
            <li
              key={key}
              aria-current={key === today ? 'date' : undefined}
              className={cn(
                'flex h-20 flex-col items-center justify-between rounded-control border border-line py-2.5',
                key === today && 'border-line-strong bg-bg-raised',
              )}
            >
              <span className={cn('text-[11px] text-muted', key === today && 'font-semibold text-ink')}>{format(day, 'EEEEE')}</span>
              <span className={cn('tabular text-sm font-medium', key !== today && 'text-ink-2')}>{format(day, 'd')}</span>
              <span className="grid h-4 place-items-center" title={state}>
                <span className="sr-only">{state}</span>
                {state === 'done' && (
                  <span className="grid h-4 w-4 place-items-center rounded-full bg-data text-bg-raised">
                    <Check size={11} strokeWidth={3} />
                  </span>
                )}
                {state === 'planned' && <span className="h-2 w-2 rounded-full border-[1.5px] border-muted" />}
                {state === 'missed' && <span className="h-0.5 w-2.5 rounded-full bg-faint" />}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
