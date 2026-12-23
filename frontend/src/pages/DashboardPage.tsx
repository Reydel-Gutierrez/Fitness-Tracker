import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { BarsChart, TrendChart } from '@/components/charts'
import { Card, Dial, Empty, Loading, Metric, Page, PageHeader, RANGE_OPTIONS, SectionTitle, Segmented } from '@/components/ui'
import { api } from '@/lib/api'
import { cn, formatDate, formatNumber, formatSigned, percentOf, titleCase } from '@/lib/utils'
import { useState } from 'react'

export function DashboardPage() {
  const [range, setRange] = useState('30d')
  const { data, isPlaceholderData } = useQuery({
    queryKey: ['dashboard', range],
    queryFn: () => api.get<Record<string, unknown>>(`/api/analytics/dashboard?range=${range}`),
    placeholderData: keepPreviousData,
  })
  if (!data) return <Loading />
  const cards = data.cards as Record<string, number | string | null>
  const weight = (data.weight_trend as { date: string; weight: number }[]) || []
  const volume = (data.volume_by_week as { week: string; volume: number }[]) || []
  const recent = (data.recent_workouts as { id: number; name: string; date: string; status: string }[]) || []
  const prs = (data.recent_prs as { date: string; exercise: string; value: number; reps: number }[]) || []
  const goals = (data.goals as { id: number; name: string; current_value: number; target_value: number; unit: string }[]) || []
  const unit = String(cards.weight_unit || '')
  const done = Number(cards.workouts_this_week ?? 0)
  const scheduled = Number(cards.scheduled_this_week ?? 0)
  const trend = data.trend_30d as number | null

  return (
    <Page className="max-w-6xl">
      <PageHeader title="Dashboard" />

      <Card className="mb-4 lg:p-8">
        <div className="grid grid-cols-3 gap-4 lg:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.1fr)] lg:items-center lg:gap-8">
          <Dial
            label="Training"
            value={String(done)}
            detail={scheduled ? `of ${scheduled} so far` : 'this week'}
            percent={scheduled ? percentOf(done, scheduled) : done ? 100 : 0}
          />
          <Dial
            label="Calories"
            value={formatNumber(cards.calories_today as number, 0)}
            detail={`of ${formatNumber(cards.calories_target as number, 0)} today`}
            percent={percentOf(cards.calories_today as number, cards.calories_target as number)}
          />
          <Dial
            label="Protein"
            value={formatNumber(cards.protein_today as number, 0)}
            detail={`of ${formatNumber(cards.protein_target as number, 0)} g today`}
            percent={percentOf(cards.protein_today as number, cards.protein_target as number)}
          />
          <div className="col-span-3 border-t border-line pt-5 lg:col-span-1 lg:border-t-0 lg:border-l lg:py-6 lg:pl-8">
            <Metric
              label="Body weight"
              value={formatNumber(cards.body_weight as number)}
              unit={unit}
              note={trend != null ? `${formatSigned(trend)} ${unit} over 30 days` : undefined}
            />
          </div>
        </div>
      </Card>

      <Segmented label="Date range" options={RANGE_OPTIONS} value={range} onChange={setRange} className="mt-8 mb-4 sm:w-fit" />
      <div className={cn('grid gap-4 transition-opacity lg:grid-cols-2', isPlaceholderData && 'opacity-60')}>
        <Card>
          <SectionTitle>Weight</SectionTitle>
          {weight.length ? (
            <TrendChart data={weight} x="date" y="weight" label="Body weight by date" unit={unit} />
          ) : (
            <Empty action={<Link to="/body" className="font-medium text-ink underline underline-offset-4">Log your weight</Link>}>
              Your weight trend starts with one entry.
            </Empty>
          )}
        </Card>
        <Card>
          <SectionTitle>Weekly training volume</SectionTitle>
          {volume.length ? (
            <BarsChart data={volume} x="week" y="volume" label="Training volume by week" unit={unit} />
          ) : (
            <Empty>Complete a strength workout to see volume.</Empty>
          )}
        </Card>
        <Card>
          <SectionTitle>Recent workouts</SectionTitle>
          {recent.length === 0 && <Empty>No sessions yet.</Empty>}
          <ul className="-my-1 divide-y divide-line">
            {recent.map((w) => (
              <li key={w.id}>
                <Link to={`/history/${w.id}`} className="flex min-h-13 items-center gap-3 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{w.name}</span>
                    <span className="block text-[13px] text-muted">
                      {formatDate(w.date)}
                      {w.status !== 'completed' && ` · ${titleCase(w.status)}`}
                    </span>
                  </span>
                  <ChevronRight size={16} className="text-faint" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <div className="grid content-start gap-4">
          <Card>
            <SectionTitle>Personal records</SectionTitle>
            {prs.length === 0 && <Empty>Records appear after completed sessions.</Empty>}
            <ul className="-my-1 divide-y divide-line">
              {prs.map((p, i) => (
                <li key={i} className="flex min-h-11 items-center justify-between gap-4 text-sm">
                  <span className="min-w-0 truncate">{p.exercise}</span>
                  <span className="tabular shrink-0 text-muted">
                    <span className="font-semibold text-ink">{formatNumber(p.value)}</span> {unit} × {p.reps}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <SectionTitle action={<Link to="/goals" className="text-[13px] text-muted hover:text-ink">All goals</Link>}>Active goals</SectionTitle>
            {goals.length === 0 && <Empty>Create a goal to track it here.</Empty>}
            <ul className="-my-1 divide-y divide-line">
              {goals.map((g) => (
                <li key={g.id} className="flex min-h-11 items-center justify-between gap-4 text-sm">
                  <span className="min-w-0 truncate">{g.name}</span>
                  <span className="tabular shrink-0 text-muted">
                    <span className="font-semibold text-ink">{formatNumber(g.current_value)}</span> / {formatNumber(g.target_value)} {g.unit}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </Page>
  )
}
