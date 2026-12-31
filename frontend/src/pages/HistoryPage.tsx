import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Trophy } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/lib/api'
import { WEEKDAYS, cn, formatDate, formatDuration, formatNumber, titleCase } from '@/lib/utils'
import type { CalendarItem, WorkoutSession } from '@/types'
import { Badge, Button, Card, Empty, IconButton, Loading, Metric, Page, PageHeader } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'

const back = 'mb-5 inline-flex h-9 items-center gap-1.5 text-sm text-muted hover:text-ink'

export function HistoryPage() {
  const { sessionId } = useParams()
  const nav = useNavigate()
  const { profile } = useAuth()
  const { data } = useQuery({
    queryKey: ['session', sessionId],
    queryFn: () => api.get<WorkoutSession>(`/api/sessions/${sessionId}`),
  })
  if (!data) return <Loading />
  const sets = data.exercises.flatMap((ex) => ex.sets).filter((s) => s.completed).length
  return (
    <Page className="max-w-3xl">
      <Link to="/workouts" className={back}><ArrowLeft size={16} /> Workouts</Link>
      <PageHeader title={data.name} eyebrow={formatDate(data.scheduled_date, 'EEEE, MMMM d')}>
        {data.status !== 'completed' && <Badge tone="warn">{titleCase(data.status)}</Badge>}
      </PageHeader>
      <Card className="mb-4 flex flex-wrap justify-between gap-4 sm:justify-start sm:gap-16">
        <Metric label="Time" value={formatDuration(data.duration_seconds)} />
        <Metric label="Volume" value={formatNumber(data.total_volume, 0)} unit={profile?.weight_unit} />
        <Metric label="Sets" value={sets} />
      </Card>
      {data.prs?.length > 0 && (
        <Card className="mb-4">
          <ul className="space-y-2">
            {data.prs.map((p) => (
              <li key={p} className="flex items-center gap-3 text-sm font-medium">
                <Trophy size={17} className="shrink-0 text-data" /> {p}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="space-y-4">
        {data.exercises.map((ex) => (
          <Card key={ex.id}>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{ex.exercise?.name}</h2>
            {ex.sets.length > 0 && (
              <table className="tabular mt-3 w-full text-sm">
                <thead className="text-left text-xs text-muted">
                  <tr>
                    <th className="w-12 pb-1.5 font-medium">Set</th>
                    <th className="pb-1.5 font-medium">Weight</th>
                    <th className="pb-1.5 font-medium">Reps</th>
                    <th className="pb-1.5 font-medium">RPE</th>
                    <th className="w-5"><span className="sr-only">Completed</span></th>
                  </tr>
                </thead>
                <tbody>
                  {ex.sets.map((s) => (
                    <tr key={s.id} className={cn('border-t border-line', !s.completed && 'text-muted')}>
                      <td className="py-2 text-muted">{s.set_number}</td>
                      <td>{formatNumber(s.weight)}</td>
                      <td>{s.reps ?? '—'}</td>
                      <td>{s.rpe ?? '—'}</td>
                      <td>{s.completed && <Check size={15} strokeWidth={2.5} className="text-data" aria-label="Yes" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {ex.cardio && (
              <p className="tabular mt-2 text-sm text-muted">
                {formatDuration(ex.cardio.duration_seconds)} · {formatNumber(ex.cardio.distance_m)} m · RPE {ex.cardio.rpe ?? '—'}
              </p>
            )}
          </Card>
        ))}
      </div>
      {data.status === 'in_progress' && (
        <Button size="lg" className="mt-6 w-full" onClick={() => nav(`/gym/${data.id}`)}>Resume workout</Button>
      )}
    </Page>
  )
}

export function CalendarPage() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [picked, setPicked] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const start = format(month, 'yyyy-MM-dd')
  const end = format(endOfMonth(month), 'yyyy-MM-dd')
  const { data = [] } = useQuery({
    queryKey: ['calendar', start, end],
    queryFn: () => api.get<CalendarItem[]>(`/api/sessions/calendar?start=${start}&end=${end}`),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
  })
  const qc = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/api/sessions/planned/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['today'] })
      return qc.invalidateQueries({ queryKey: ['calendar'] })
    },
  })
  const today = format(new Date(), 'yyyy-MM-dd')
  const days = eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) })
  const pickedItems = data.filter((i) => i.date === picked)

  function move(by: number) {
    const next = addMonths(month, by)
    setMonth(next)
    setPicked(isSameMonth(next, new Date()) ? today : format(next, 'yyyy-MM-dd'))
  }

  return (
    <Page className="max-w-3xl">
      <Link to="/workouts" className={back}><ArrowLeft size={16} /> Workouts</Link>
      <PageHeader title={format(month, 'MMMM yyyy')}>
        <IconButton label="Previous month" onClick={() => move(-1)}><ChevronLeft size={20} /></IconButton>
        <IconButton label="Next month" onClick={() => move(1)}><ChevronRight size={20} /></IconButton>
      </PageHeader>
      <Card className="px-2 sm:px-5">
        <div className="mb-2 grid grid-cols-7 text-center text-xs text-muted" aria-hidden="true">
          {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((day) => {
            const key = format(day, 'yyyy-MM-dd')
            if (!isSameMonth(day, month)) return <span key={key} />
            const items = data.filter((i) => i.date === key)
            const summary = items.map((i) => `${i.name}, ${i.status.replaceAll('_', ' ')}`).join('; ')
            return (
              <button
                key={key}
                type="button"
                aria-pressed={picked === key}
                aria-label={`${format(day, 'EEEE, MMMM d')}${summary ? `: ${summary}` : ''}`}
                onClick={() => setPicked(key)}
                className={cn(
                  'flex h-14 flex-col items-center justify-center gap-1.5 rounded-control border border-transparent transition hover:bg-bg-overlay',
                  picked === key && 'border-line-strong bg-bg-overlay',
                )}
              >
                <span className={cn('tabular text-sm text-ink-2', key === today && 'font-semibold text-ink underline underline-offset-4')}>{format(day, 'd')}</span>
                <span className="flex h-2 gap-1">
                  {items.map((item, i) => (
                    <span
                      key={i}
                      className={cn(
                        'h-2 w-2 rounded-full',
                        item.status === 'completed' ? 'bg-data' : item.status === 'missed' ? 'h-0.5 w-2.5 self-center bg-faint' : 'border-[1.5px] border-muted',
                      )}
                    />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
        <div className="mt-4 flex gap-5 border-t border-line px-2 pt-3 text-xs text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-data" /> Done</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full border-[1.5px] border-muted" /> Planned</span>
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-2.5 bg-faint" /> Missed</span>
        </div>
      </Card>
      <h2 className="mt-6 mb-3 text-[15px] font-semibold">{formatDate(picked, 'EEEE, MMMM d')}</h2>
      {pickedItems.length === 0 ? (
        <Empty>Rest day.</Empty>
      ) : (
        <div className="space-y-2">
          {pickedItems.map((item, i) => {
            const row = (
              <>
                <span className="min-w-0 truncate font-medium">{item.name}</span>
                <Badge tone={item.status === 'completed' ? 'good' : 'neutral'}>{titleCase(item.status)}</Badge>
              </>
            )
            const box = 'flex h-14 items-center justify-between gap-3 rounded-card border border-line bg-bg-raised px-4 text-sm'
            return item.session_id ? (
              <Link key={i} to={`/history/${item.session_id}`} className={cn(box, 'hover:bg-bg-overlay')}>{row}</Link>
            ) : (
              <div key={i} className={box}>
                {item.id?.startsWith('plan-') ? (
                  <Link to={`/workouts/${item.template_id}`} className="flex h-full min-w-0 flex-1 items-center justify-between gap-3">{row}</Link>
                ) : row}
                {item.id && item.date >= today && (
                  <Button variant="ghost" size="sm" disabled={remove.isPending} aria-label={`Take ${item.name} off this day`} onClick={() => remove.mutate(item.id!)}>
                    Take off
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Page>
  )
}
