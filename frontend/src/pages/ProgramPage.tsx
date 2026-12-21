import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Plus, Trash2, X } from 'lucide-react'
import { Badge, Button, Card, Empty, IconButton, Page, PageHeader, SectionTitle, Select } from '@/components/ui'
import { api } from '@/lib/api'
import { WEEKDAYS, WEEKDAYS_FULL, cn, programWorkoutTitle, withoutWeekday } from '@/lib/utils'
import type { WorkoutTemplate } from '@/types'

type ProgramWorkout = {
  id: number
  weekday: number
  template_id: number
  name_override: string | null
  template: { id: number; name: string } | null
}

type Program = {
  id: number
  name: string
  notes: string | null
  generated: boolean
  is_active: boolean
  workouts: ProgramWorkout[]
}

export function ProgramPage() {
  const qc = useQueryClient()
  const nav = useNavigate()
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [addingDay, setAddingDay] = useState<number | null>(null)
  const [addTemplateId, setAddTemplateId] = useState<number | ''>('')
  const [adding, setAdding] = useState(false)
  const { data: active } = useQuery({ queryKey: ['program-active'], queryFn: () => api.get<Program | null>('/api/programs/active') })
  const { data: all = [] } = useQuery({ queryKey: ['programs'], queryFn: () => api.get<Program[]>('/api/programs') })
  const { data: templates = [] } = useQuery({ queryKey: ['workouts'], queryFn: () => api.get<WorkoutTemplate[]>('/api/workouts') })

  async function invalidateProgram() {
    void qc.invalidateQueries({ queryKey: ['programs'] })
    void qc.invalidateQueries({ queryKey: ['program-active'] })
    void qc.invalidateQueries({ queryKey: ['workouts'] })
    void qc.invalidateQueries({ queryKey: ['today'] })
  }

  async function persist(program: Program, workouts: ProgramWorkout[]) {
    await api.put(`/api/programs/${program.id}`, {
      name: program.name,
      notes: program.notes,
      is_active: program.is_active,
      workouts: workouts.map((w, i) => ({
        template_id: w.template_id,
        weekday: w.weekday,
        position: i,
        name_override: null,
      })),
    })
    await invalidateProgram()
  }

  async function generate() {
    const program = await api.post<Program>('/api/programs/generate')
    await invalidateProgram()
    nav('/program')
    return program
  }

  async function createBlank() {
    await api.post<Program>('/api/programs', { name: 'My program', notes: null, is_active: true, workouts: [] })
    await invalidateProgram()
  }

  async function remove(program: Program) {
    const count = program.workouts.length
    const ok = window.confirm(
      count
        ? `Delete "${program.name}" and its ${count} workout${count === 1 ? '' : 's'}? This cannot be undone.`
        : `Delete "${program.name}"? This cannot be undone.`,
    )
    if (!ok) return
    setDeletingId(program.id)
    try {
      await api.del(`/api/programs/${program.id}`)
      await invalidateProgram()
    } finally {
      setDeletingId(null)
    }
  }

  async function addToDay(weekday: number) {
    if (!active || addTemplateId === '') return
    setAdding(true)
    try {
      await persist(active, [
        ...active.workouts,
        {
          id: 0,
          weekday,
          template_id: Number(addTemplateId),
          name_override: null,
          template: templates.find((t) => t.id === Number(addTemplateId)) || null,
        },
      ])
      setAddTemplateId('')
      setAddingDay(null)
    } finally {
      setAdding(false)
    }
  }

  const today = (new Date().getDay() + 6) % 7

  return (
    <Page className="max-w-4xl">
      <PageHeader title="Program">
        {!active && <Button variant="secondary" onClick={() => void createBlank()}>New program</Button>}
        <Button variant={active ? 'secondary' : 'primary'} onClick={() => void generate()}>Generate program</Button>
      </PageHeader>
      {active ? (
        <Card className="mb-8 p-0 sm:p-0">
          <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold tracking-[-0.02em]">{active.name}</h2>
              {active.notes && <p className="mt-1 text-sm leading-relaxed text-muted">{active.notes}</p>}
            </div>
            <IconButton
              label={`Delete ${active.name}`}
              className="-mt-1.5 -mr-1.5 hover:text-danger"
              disabled={deletingId === active.id}
              onClick={() => void remove(active)}
            >
              <Trash2 size={17} />
            </IconButton>
          </div>
          <ul>
            {WEEKDAYS_FULL.map((day, weekday) => {
              const items = active.workouts.filter((w) => w.weekday === weekday)
              const picking = addingDay === weekday
              return (
                <li key={day} className="border-t border-line px-4 py-2 sm:px-5">
                  <div className="flex min-h-12 items-center gap-3">
                    <span className={cn('w-10 shrink-0 text-sm text-muted', weekday === today && 'font-semibold text-ink')}>{WEEKDAYS[weekday]}</span>
                    <div className="min-w-0 flex-1 space-y-1">
                      {items.map((w) => (
                        <div key={w.id} className="flex items-center gap-1">
                          <Link
                            to={`/workouts/${w.template_id}`}
                            className="flex h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-control bg-bg-overlay px-3 text-sm font-medium hover:opacity-85"
                          >
                            <span className="truncate">{withoutWeekday(programWorkoutTitle(w))}</span>
                            <ChevronRight size={16} className="shrink-0 text-muted" />
                          </Link>
                          <IconButton
                            label={`Remove ${programWorkoutTitle(w)} from ${day}`}
                            onClick={() => void persist(active, active.workouts.filter((item) => item.id !== w.id))}
                          >
                            <X size={17} />
                          </IconButton>
                        </div>
                      ))}
                      {items.length === 0 && <span className="text-sm text-muted">Rest</span>}
                    </div>
                    <IconButton
                      label={picking ? 'Cancel' : `Add workout to ${day}`}
                      aria-expanded={picking}
                      className="-mr-2 self-start"
                      onClick={() => {
                        setAddingDay(picking ? null : weekday)
                        setAddTemplateId('')
                      }}
                    >
                      <Plus size={18} className={cn('transition', picking && 'rotate-45')} />
                    </IconButton>
                  </div>
                  {picking && (
                    <div className="mt-1 mb-2 sm:ml-13">
                      {templates.length === 0 ? (
                        <p className="text-sm text-muted">
                          Create a workout first, then add it to this day.{' '}
                          <Link to="/workouts/new" className="font-medium text-ink underline underline-offset-4">New workout</Link>
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <Select
                            aria-label={`Workout for ${day}`}
                            className="min-w-48 flex-1"
                            value={addTemplateId}
                            onChange={(e) => setAddTemplateId(e.target.value ? Number(e.target.value) : '')}
                          >
                            <option value="">Choose a workout</option>
                            {templates.map((t) => (
                              <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                          </Select>
                          <Button disabled={addTemplateId === '' || adding} onClick={() => void addToDay(weekday)}>
                            Add to {day}
                          </Button>
                          <Link to="/workouts/new" className="px-2 text-sm text-muted hover:text-ink">Create new workout</Link>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
      ) : (
        <Card className="mb-8">
          <Empty>No active program. Generate one from your goal and equipment, or start blank and add workouts you already made.</Empty>
        </Card>
      )}
      {all.length > 0 && (
        <>
          <SectionTitle>All programs</SectionTitle>
          <Card className="py-1 sm:py-1">
            <ul className="divide-y divide-line">
              {all.map((p) => (
                <li key={p.id} className="flex min-h-14 items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <span className="truncate">{p.name}</span> {p.is_active && <Badge tone="good">Active</Badge>}
                    </div>
                    <div className="text-[13px] text-muted">
                      {p.workouts.length} workout{p.workouts.length === 1 ? '' : 's'}
                    </div>
                  </div>
                  <IconButton label={`Delete ${p.name}`} className="-mr-2 hover:text-danger" disabled={deletingId === p.id} onClick={() => void remove(p)}>
                    <Trash2 size={17} />
                  </IconButton>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </Page>
  )
}
