import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, CalendarDays, CalendarPlus, Copy, Play, Plus, Trash2 } from 'lucide-react'
import { Button, Card, Empty, Field, IconButton, Input, Page, PageHeader, SectionTitle, Select, Textarea } from '@/components/ui'
import { api } from '@/lib/api'
import { WEEKDAYS_FULL, titleCase } from '@/lib/utils'
import type { PrescribedSet, TemplateExercise, WorkoutTemplate, Exercise } from '@/types'
import { ExercisePicker } from '@/features/exercises/ExercisePicker'
import { ExerciseImage } from '@/features/exercises/ExerciseImage'

export function WorkoutsPage() {
  const { data = [] } = useQuery({
    queryKey: ['workouts'],
    queryFn: () => api.get<WorkoutTemplate[]>('/api/workouts'),
  })
  const { data: activeProgram } = useQuery({
    queryKey: ['program-active'],
    queryFn: () => api.get<{ id: number; name: string; notes: string | null; is_active: boolean; workouts: unknown[] } | null>('/api/programs/active'),
  })
  const qc = useQueryClient()
  const nav = useNavigate()
  const [assignId, setAssignId] = useState<number | null>(null)
  const [assignDay, setAssignDay] = useState(0)
  const [assigning, setAssigning] = useState(false)

  async function addToProgram() {
    if (!activeProgram || assignId == null) return
    setAssigning(true)
    try {
      const program = await api.get<{
        id: number
        name: string
        notes: string | null
        is_active: boolean
        workouts: { template_id: number; weekday: number }[]
      }>(`/api/programs/${activeProgram.id}`)
      await api.put(`/api/programs/${program.id}`, {
        name: program.name,
        notes: program.notes,
        is_active: program.is_active,
        workouts: [
          ...program.workouts.map((w, i) => ({
            template_id: w.template_id,
            weekday: w.weekday,
            position: i,
            name_override: null,
          })),
          { template_id: assignId, weekday: assignDay, position: program.workouts.length, name_override: null },
        ],
      })
      void qc.invalidateQueries({ queryKey: ['programs'] })
      void qc.invalidateQueries({ queryKey: ['program-active'] })
      void qc.invalidateQueries({ queryKey: ['today'] })
      setAssignId(null)
    } finally {
      setAssigning(false)
    }
  }

  return (
    <Page className="max-w-4xl">
      <PageHeader title="Workouts">
        <Button variant="secondary" onClick={() => nav('/workouts/calendar')}>
          <CalendarDays size={17} /> Calendar
        </Button>
        <Button onClick={() => nav('/workouts/new')}>
          <Plus size={17} /> New workout
        </Button>
      </PageHeader>
      <div className="grid gap-3 md:grid-cols-2 md:items-start">
        {data.map((w) => (
          <Card key={w.id}>
            <Link to={`/workouts/${w.id}`} className="block">
              <h2 className="text-xl leading-tight font-semibold tracking-[-0.025em]">{w.name}</h2>
              <p className="tabular mt-1 text-sm text-muted">
                {w.exercises.length} exercises · {w.estimated_duration_minutes || '—'} min
              </p>
              {w.exercises.length > 0 && (
                <div className="mt-4 flex items-center gap-1.5">
                  {w.exercises.slice(0, 5).map((ex, i) => (
                    <ExerciseImage key={ex.id ?? i} src={ex.exercise?.thumbnail} alt="" size={48} className="h-12 w-12 rounded-control" />
                  ))}
                  {w.exercises.length > 5 && <span className="tabular pl-1.5 text-[13px] text-muted">+{w.exercises.length - 5}</span>}
                </div>
              )}
            </Link>
            <div className="mt-4 flex items-center gap-2">
              <Button
                variant="solid"
                className="flex-1 sm:max-md:flex-none sm:px-6 md:max-lg:px-3 lg:flex-none"
                onClick={() =>
                  api.post<{ id: number }>('/api/sessions', { template_id: w.id }).then((s) => nav(`/gym/${s.id}`))
                }
              >
                <Play size={15} fill="currentColor" /> Start
              </Button>
              {activeProgram && (
                <Button
                  variant="secondary"
                  aria-expanded={assignId === w.id}
                  onClick={() => {
                    setAssignId(assignId === w.id ? null : w.id)
                    setAssignDay(0)
                  }}
                >
                  <CalendarPlus size={16} /> Schedule
                </Button>
              )}
              <IconButton
                label={`Duplicate ${w.name}`}
                className="border border-line-strong"
                onClick={() => api.post(`/api/workouts/${w.id}/duplicate`).then(() => qc.invalidateQueries({ queryKey: ['workouts'] }))}
              >
                <Copy size={16} />
              </IconButton>
            </div>
            {assignId === w.id && activeProgram && (
              <div className="mt-4 flex items-end gap-2 border-t border-line pt-4">
                <div className="min-w-0 flex-1">
                  <Field label={`Add to ${activeProgram.name} on`}>
                    <Select value={assignDay} onChange={(e) => setAssignDay(Number(e.target.value))}>
                      {WEEKDAYS_FULL.map((day, i) => (
                        <option key={day} value={i}>{day}</option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Button variant="solid" disabled={assigning} onClick={() => void addToProgram()}>
                  Add
                </Button>
              </div>
            )}
          </Card>
        ))}
        {data.length === 0 && (
          <Card>
            <Empty action={<Link to="/program" className="font-medium text-ink underline underline-offset-4">Generate a program</Link>}>
              No workouts yet. Create one, or generate a program from your goal and equipment.
            </Empty>
          </Card>
        )}
      </div>
    </Page>
  )
}

const SET_TYPES = ['warmup', 'working', 'drop', 'failure', 'backoff']
const SET_FIELDS = [
  ['target_reps', 'Reps'],
  ['min_reps', 'Min'],
  ['max_reps', 'Max'],
  ['target_rpe', 'RPE'],
  ['rest_seconds', 'Rest (s)'],
] as const
const SET_COLUMNS = 'grid grid-cols-[minmax(4.75rem,1.6fr)_repeat(5,minmax(0,1fr))] gap-1.5'

function emptySet(n: number): PrescribedSet {
  return {
    set_number: n,
    set_type: 'working',
    target_reps: 8,
    min_reps: 6,
    max_reps: 10,
    target_effort: 'medium',
    target_rpe: 7,
    rest_seconds: 90,
    target_weight: null,
    target_duration_seconds: null,
    target_distance_m: null,
    notes: null,
  }
}

export function WorkoutEditorPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const isNew = !id || id === 'new'
  const { data } = useQuery({
    queryKey: ['workout', id],
    queryFn: () => api.get<WorkoutTemplate>(`/api/workouts/${id}`),
    enabled: !isNew,
  })
  const [name, setName] = useState(data?.name || '')
  const [notes, setNotes] = useState(data?.notes || '')
  const [duration, setDuration] = useState(String(data?.estimated_duration_minutes || 45))
  const [exercises, setExercises] = useState<TemplateExercise[]>(data?.exercises || [])
  const [picker, setPicker] = useState<number | 'new' | null>(null)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    if (!isNew && data && !hydrated) {
      setName(data.name)
      setNotes(data.notes || '')
      setDuration(String(data.estimated_duration_minutes || 45))
      setExercises(data.exercises)
      setHydrated(true)
    }
  }, [data, isNew, hydrated])

  async function save() {
    const payload = {
      name,
      notes,
      estimated_duration_minutes: Number(duration) || null,
      exercises: exercises.map((ex, i) => ({
        exercise_id: ex.exercise_id,
        position: i,
        notes: ex.notes,
        rest_seconds: ex.rest_seconds,
        sets: ex.sets.map((s, si) => ({ ...s, set_number: si + 1 })),
      })),
    }
    const saved = isNew
      ? await api.post<WorkoutTemplate>('/api/workouts', payload)
      : await api.put<WorkoutTemplate>(`/api/workouts/${id}`, payload)
    void qc.invalidateQueries({ queryKey: ['workouts'] })
    void qc.invalidateQueries({ queryKey: ['workout', String(saved.id)] })
    void qc.invalidateQueries({ queryKey: ['programs'] })
    void qc.invalidateQueries({ queryKey: ['program-active'] })
    void qc.invalidateQueries({ queryKey: ['today'] })
    nav(`/workouts/${saved.id}`)
  }

  function updateExercise(idx: number, patch: Partial<TemplateExercise>) {
    setExercises(exercises.map((ex, i) => (i === idx ? { ...ex, ...patch } : ex)))
  }

  function updateSet(idx: number, setIdx: number, patch: Partial<PrescribedSet>) {
    updateExercise(idx, { sets: exercises[idx].sets.map((s, i) => (i === setIdx ? { ...s, ...patch } : s)) })
  }

  function move(idx: number, by: number) {
    const next = [...exercises]
    ;[next[idx + by], next[idx]] = [next[idx], next[idx + by]]
    setExercises(next)
  }

  return (
    <Page className="max-w-3xl">
      <Link to="/workouts" className="mb-5 inline-flex h-9 items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} /> Workouts
      </Link>
      <PageHeader title={isNew ? 'New workout' : 'Edit workout'} />
      <Card className="space-y-4">
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Upper body" />
          </Field>
          <Field label="Minutes">
            <Input inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} />
          </Field>
        </div>
        <Field label="Notes">
          <Textarea className="min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </Card>

      <SectionTitle className="mt-8">Exercises</SectionTitle>
      <div className="space-y-3">
        {exercises.map((ex, idx) => {
          const exerciseName = ex.exercise?.name || `Exercise ${ex.exercise_id}`
          const isCardio = ['cardio', 'timed', 'distance'].includes(ex.exercise?.exercise_type || '')
          const first = ex.sets[0] || emptySet(1)
          return (
            <Card key={`${ex.exercise_id}-${idx}`} className="px-3 sm:px-5">
              <div className="mb-3 flex items-center gap-3">
                <ExerciseImage src={ex.exercise?.thumbnail} alt="" size={44} className="h-11 w-11 shrink-0 rounded-control" />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] leading-tight font-semibold tracking-[-0.01em]">{exerciseName}</div>
                  <div className="mt-0.5 text-[13px] text-muted">{titleCase(ex.exercise?.exercise_type)}</div>
                </div>
                <div className="-mr-1 flex">
                  <IconButton label={`Move ${exerciseName} up`} className="w-9" disabled={idx === 0} onClick={() => move(idx, -1)}><ArrowUp size={17} /></IconButton>
                  <IconButton label={`Move ${exerciseName} down`} className="w-9" disabled={idx === exercises.length - 1} onClick={() => move(idx, 1)}><ArrowDown size={17} /></IconButton>
                  <IconButton label={`Remove ${exerciseName}`} className="w-9 hover:text-danger" onClick={() => setExercises(exercises.filter((_, i) => i !== idx))}><Trash2 size={16} /></IconButton>
                </div>
              </div>
              {isCardio ? (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Duration (sec)">
                    <Input
                      inputMode="numeric"
                      value={ex.sets[0]?.target_duration_seconds ?? 1200}
                      onChange={(e) => updateExercise(idx, { sets: [{ ...first, target_duration_seconds: Number(e.target.value) }] })}
                    />
                  </Field>
                  <Field label="Effort">
                    <Input
                      value={ex.sets[0]?.target_effort ?? 'medium'}
                      onChange={(e) => updateExercise(idx, { sets: [{ ...first, target_effort: e.target.value }] })}
                    />
                  </Field>
                </div>
              ) : (
                <>
                  <div className={`${SET_COLUMNS} mb-1.5 text-center text-[11px] font-medium text-muted`} aria-hidden="true">
                    <span className="pl-2 text-left">Type</span>
                    {SET_FIELDS.map(([key, label]) => <span key={key}>{label}</span>)}
                  </div>
                  <div className="space-y-1.5">
                    {ex.sets.map((s, si) => (
                      <div key={si} className={SET_COLUMNS}>
                        <select
                          aria-label={`Set ${si + 1} type`}
                          className="h-11 min-w-0 appearance-none truncate rounded-control border border-line-strong bg-bg-raised px-2 text-[13px] text-ink outline-none focus:border-data md:pointer-coarse:text-base"
                          value={s.set_type}
                          onChange={(e) => updateSet(idx, si, { set_type: e.target.value })}
                        >
                          {[...new Set([...SET_TYPES, s.set_type])].map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}
                        </select>
                        {SET_FIELDS.map(([key, label]) => (
                          <Input
                            key={key}
                            aria-label={`Set ${si + 1} ${label}`}
                            className="px-0.5 text-center"
                            inputMode="decimal"
                            value={s[key] ?? ''}
                            onChange={(e) => updateSet(idx, si, { [key]: e.target.value === '' ? null : Number(e.target.value) })}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </>
              )}
              <div className="mt-3 flex gap-1">
                {!isCardio && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => updateExercise(idx, { sets: [...ex.sets, emptySet(ex.sets.length + 1)] })}>
                      <Plus size={15} /> Add set
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => updateExercise(idx, { sets: ex.sets.slice(0, -1) })}>Remove set</Button>
                  </>
                )}
                <Button size="sm" variant="ghost" onClick={() => setPicker(idx)}>Replace</Button>
              </div>
            </Card>
          )
        })}
        <Button variant="secondary" className="w-full" onClick={() => setPicker('new')}>
          <Plus size={17} /> Add exercise
        </Button>
      </div>
      <div className="mt-8 flex gap-2">
        <Button size="lg" className="flex-1" onClick={() => void save()}>Save workout</Button>
        {!isNew && (
          <Button
            size="lg"
            variant="danger"
            onClick={() => api.del(`/api/workouts/${id}`).then(() => nav('/workouts'))}
          >
            Delete
          </Button>
        )}
      </div>
      {picker !== null && (
        <ExercisePicker
          onClose={() => setPicker(null)}
          onSelect={(eid) => {
            api.get<Exercise>(`/api/exercises/${eid}`).then((exercise) => {
              const te: TemplateExercise = {
                exercise_id: eid,
                position: exercises.length,
                notes: null,
                rest_seconds: 90,
                exercise: exercise as never,
                sets: [emptySet(1), emptySet(2), emptySet(3)],
              }
              if (picker === 'new') setExercises([...exercises, te])
              else {
                const next = [...exercises]
                next[picker] = { ...te, position: picker }
                setExercises(next)
              }
              setPicker(null)
            })
          }}
        />
      )}
    </Page>
  )
}
