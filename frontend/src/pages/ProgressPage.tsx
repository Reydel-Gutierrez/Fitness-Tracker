import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { BarsChart, TrendChart } from '@/components/charts'
import { Card, Empty, Loading, Page, PageHeader, RANGE_OPTIONS, SectionTitle, Segmented } from '@/components/ui'
import { api } from '@/lib/api'
import { cn, formatDuration, titleCase } from '@/lib/utils'

export function ProgressPage() {
  const [range, setRange] = useState('30d')
  const { data, isPlaceholderData } = useQuery({
    queryKey: ['progress', range],
    queryFn: () => api.get<Record<string, unknown>>(`/api/analytics/progress?range=${range}`),
    placeholderData: keepPreviousData,
  })
  if (!data) return <Loading />
  const body = data.body as { weight: { date: string; weight: number }[] }
  const training = data.training as { volume: object[]; frequency: object[]; sets_per_muscle: { muscle: string; sets: number }[] }
  const cardio = data.cardio as object[]
  const nutrition = data.nutrition as object[]
  const unit = data.weight_unit as string
  const muscles = training.sets_per_muscle || []
  const mostSets = Math.max(1, ...muscles.map((m) => m.sets))

  return (
    <Page className="max-w-6xl">
      <PageHeader title="Progress" />
      <Segmented label="Date range" options={RANGE_OPTIONS} value={range} onChange={setRange} className="mb-4 sm:w-fit" />
      <div className={cn('grid gap-4 transition-opacity lg:grid-cols-2', isPlaceholderData && 'opacity-60')}>
        <Card>
          <SectionTitle>Training volume</SectionTitle>
          {training.volume?.length ? (
            <BarsChart data={training.volume} x="date" y="volume" label="Training volume by session" unit={unit} />
          ) : (
            <Empty>Finish a strength workout to see volume.</Empty>
          )}
        </Card>
        <Card>
          <SectionTitle>Weight</SectionTitle>
          {body.weight?.length ? (
            <TrendChart data={body.weight} x="date" y="weight" label="Body weight by date" unit={unit} />
          ) : (
            <Empty>Log your weight to see the trend.</Empty>
          )}
        </Card>
        <Card className="lg:row-span-2">
          <SectionTitle>Sets per muscle</SectionTitle>
          {muscles.length === 0 && <Empty>No sets in this range.</Empty>}
          <ul className="space-y-3.5">
            {muscles.map((m) => (
              <li key={m.muscle} className="text-sm">
                <div className="mb-1.5 flex justify-between gap-4">
                  <span>{titleCase(m.muscle)}</span>
                  <span className="tabular font-medium">{m.sets}</span>
                </div>
                <div className="h-1.5" aria-hidden="true">
                  <div className="h-full rounded-r-full bg-data" style={{ width: `${(m.sets / mostSets) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <SectionTitle>Workouts per week</SectionTitle>
          {training.frequency?.length ? (
            <BarsChart data={training.frequency} x="week" y="count" label="Workouts by week" format={(v) => `${v} ${v === 1 ? 'workout' : 'workouts'}`} />
          ) : (
            <Empty>No workouts in this range.</Empty>
          )}
        </Card>
        <Card>
          <SectionTitle>Calories</SectionTitle>
          {nutrition?.length ? (
            <TrendChart data={nutrition} x="date" y="calories" label="Calories by day" unit="kcal" />
          ) : (
            <Empty>No food logged in this range.</Empty>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <SectionTitle>Cardio minutes per week</SectionTitle>
          {cardio?.length ? (
            <BarsChart
              data={(cardio as { week: string; duration: number }[]).map((c) => ({ week: c.week, minutes: c.duration / 60 }))}
              x="week"
              y="minutes"
              label="Cardio by week"
              format={(v) => formatDuration(v * 60)}
            />
          ) : (
            <Empty>No cardio in this range.</Empty>
          )}
        </Card>
      </div>
    </Page>
  )
}
