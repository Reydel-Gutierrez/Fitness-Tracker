import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeftRight, Check, Pause, Play, Plus, SkipForward, X } from 'lucide-react'
import { Button, Card, ErrorNote, Field, IconButton, Input, Loading, ProgressBar } from '@/components/ui'
import { api } from '@/lib/api'
import { cn, formatDuration, formatNumber, formatPace, titleCase } from '@/lib/utils'
import type { PerformedExercise, PerformedSet, WorkoutSession } from '@/types'
import { useAuth } from '@/hooks/useAuth'
import { ExercisePicker } from '@/features/exercises/ExercisePicker'
import { ExerciseImage } from '@/features/exercises/ExerciseImage'

function restKey(sessionId: string) {
  return `ft_rest_${sessionId}`
}

export function remainingSeconds(endsAt: number, now: number) {
  return Math.max(0, Math.ceil((endsAt - now) / 1000))
}

/** The API may send UTC times without an offset, which Date would read as local. */
export function elapsedSeconds(startedAt: string | null, now: number) {
  if (!startedAt) return null
  const iso = /(Z|[+-]\d{2}:?\d{2})$/.test(startedAt) ? startedAt : `${startedAt}Z`
  const seconds = Math.floor((now - Date.parse(iso)) / 1000)
  return Number.isNaN(seconds) ? null : Math.max(0, seconds)
}

export function GymPage() {
  const { sessionId } = useParams()
  const nav = useNavigate()
  const { profile } = useAuth()
  const [session, setSession] = useState<WorkoutSession | null>(null)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())
  const [endsAt, setEndsAt] = useState<number | null>(() => {
    const raw = sessionId ? localStorage.getItem(restKey(sessionId)) : null
    return raw ? Number(raw) : null
  })
  const [restTotal, setRestTotal] = useState(0)
  const [pausedLeft, setPausedLeft] = useState<number | null>(null)
  const [picker, setPicker] = useState<{ mode: 'add' | 'replace'; exerciseId?: number } | null>(null)
  const wu = profile?.weight_unit || 'lb'

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [])

  async function reload() {
    if (!sessionId) return
    const data = await api.get<WorkoutSession>(`/api/sessions/${sessionId}`)
    setSession(data)
  }

  useEffect(() => {
    void reload().catch((e) => setError(e.message))
  }, [sessionId])

  function startRest(seconds: number) {
    if (!sessionId || !seconds) return
    const next = Date.now() + seconds * 1000
    setEndsAt(next)
    setRestTotal((total) => Math.max(seconds, pausedLeft !== null ? total : 0))
    setPausedLeft(null)
    localStorage.setItem(restKey(sessionId), String(next))
  }

  function clearRest() {
    setEndsAt(null)
    setPausedLeft(null)
    if (sessionId) localStorage.removeItem(restKey(sessionId))
  }

  const left = endsAt ? remainingSeconds(endsAt, now) : pausedLeft ?? 0
  const resting = Boolean(endsAt && left > 0) || pausedLeft !== null

  async function patchSet(setId: number, body: Record<string, unknown>) {
    if (!sessionId) return
    const data = await api.patch<WorkoutSession>(`/api/sessions/${sessionId}/sets/${setId}`, body)
    setSession(data)
  }

  async function completeSet(ex: PerformedExercise, set: PerformedSet) {
    await patchSet(set.id, {
      weight: set.weight,
      reps: set.reps,
      rpe: set.rpe,
      added_weight: set.added_weight,
      assisted_weight: set.assisted_weight,
      completed: true,
    })
    startRest(set.rest_seconds || 90)
  }

  async function finish() {
    if (!sessionId) return
    await api.post(`/api/sessions/${sessionId}/finish`, {})
    if (sessionId) localStorage.removeItem(restKey(sessionId))
    nav(`/history/${sessionId}`)
  }

  if (!session) return error ? <div className="p-6"><ErrorNote>{error}</ErrorNote></div> : <Loading label="Loading workout" />

  const sets = session.exercises.filter((ex) => !ex.skipped).flatMap((ex) => ex.sets.filter((s) => !s.skipped))
  const doneSets = sets.filter((s) => s.completed).length
  const nextSetId = sets.find((s) => !s.completed)?.id
  const elapsed = elapsedSeconds(session.started_at, now)

  return (
    <div className={cn('mx-auto min-h-svh max-w-2xl bg-bg md:max-w-3xl lg:max-w-6xl', resting ? 'pb-60 sm:pb-40' : 'pb-36 sm:pb-12')}>
      <header
        className="sticky top-(--safe-top) z-20 border-b border-line bg-bg"
        style={{
          paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
        }}
      >
        <div className="grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <IconButton label="Exit workout" className="-ml-3 h-12 w-12" onClick={() => nav('/today')}>
            <X size={22} />
          </IconButton>
          <div className="min-w-0 text-center">
            <div className="truncate text-[15px] font-semibold tracking-[-0.01em]">{session.name}</div>
            <div className="tabular text-xs text-muted">
              {sets.length > 0 ? `${doneSets} of ${sets.length} sets` : `${session.exercises.length} exercises`}
            </div>
          </div>
          <div className="flex items-center justify-end gap-3">
            <span className="tabular text-sm font-medium" aria-label="Elapsed time">{formatDuration(elapsed)}</span>
            <Button size="sm" variant="solid" className="hidden sm:inline-flex" onClick={() => void finish()}>
              Finish
            </Button>
          </div>
        </div>
        {sets.length > 0 && <ProgressBar label="Sets completed" percent={(doneSets / sets.length) * 100} className="-mb-px h-0.5 rounded-none" />}
      </header>

      <div className="grid gap-4 px-4 py-4 lg:grid-cols-2 lg:items-start">
        {session.exercises.map((ex) => (
          <ExerciseBlock
            key={ex.id}
            ex={ex}
            unit={wu}
            nextSetId={nextSetId}
            onChangeSet={(set, patch) => {
              setSession((cur) => {
                if (!cur) return cur
                return {
                  ...cur,
                  exercises: cur.exercises.map((e) =>
                    e.id === ex.id ? { ...e, sets: e.sets.map((s) => (s.id === set.id ? { ...s, ...patch } : s)) } : e,
                  ),
                }
              })
            }}
            onComplete={(set) => void completeSet(ex, set)}
            onUndo={(set) => void patchSet(set.id, { completed: false })}
            onSkipSet={(set) => void patchSet(set.id, { skipped: true })}
            onAddSet={() =>
              void api.post<WorkoutSession>(`/api/sessions/${session.id}/exercises/${ex.id}/sets`).then(setSession)
            }
            onRemoveSet={(set) =>
              void api.del<WorkoutSession>(`/api/sessions/${session.id}/sets/${set.id}`).then(setSession)
            }
            onCardio={(body) =>
              void api.patch<WorkoutSession>(`/api/sessions/${session.id}/exercises/${ex.id}/cardio`, body).then(setSession)
            }
            onSkipEx={() =>
              void api.post<WorkoutSession>(`/api/sessions/${session.id}/exercises/${ex.id}/skip`).then(setSession)
            }
            onReplace={() => setPicker({ mode: 'replace', exerciseId: ex.id })}
            onAcceptSuggestion={() =>
              ex.suggestion && void api.post(`/api/sessions/recommendations/${ex.suggestion.id}`, { status: 'accepted' }).then(reload)
            }
            onIgnoreSuggestion={() =>
              ex.suggestion && void api.post(`/api/sessions/recommendations/${ex.suggestion.id}`, { status: 'ignored' }).then(reload)
            }
          />
        ))}
        <Button variant="secondary" className="w-full lg:col-span-2" onClick={() => setPicker({ mode: 'add' })}>
          <Plus size={16} /> Add exercise
        </Button>
      </div>

      <div
        className={cn('fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg-raised px-4 pt-3', !resting && 'sm:hidden')}
        style={{
          paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
          paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
        }}
      >
        <div className="mx-auto max-w-2xl md:max-w-3xl">
          {resting && (
            <section aria-label="Rest timer" className="mb-3">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="eyebrow">{pausedLeft !== null ? 'Rest paused' : 'Rest'}</div>
                  <div className="numeral mt-1.5 text-5xl">{formatDuration(left)}</div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    className="w-11 px-0"
                    aria-label={pausedLeft !== null ? 'Resume rest' : 'Pause rest'}
                    onClick={() => {
                      if (pausedLeft !== null) {
                        startRest(pausedLeft)
                      } else if (endsAt) {
                        setPausedLeft(left)
                        setEndsAt(null)
                        if (sessionId) localStorage.removeItem(restKey(sessionId))
                      }
                    }}
                  >
                    {pausedLeft !== null ? <Play size={18} /> : <Pause size={18} />}
                  </Button>
                  <Button variant="secondary" className="px-3" onClick={() => startRest(left + 30)}>
                    +30s
                  </Button>
                  <Button variant="secondary" className="px-3" onClick={clearRest}>
                    <SkipForward size={16} /> Skip
                  </Button>
                </div>
              </div>
              <ProgressBar label="Rest remaining" percent={(left / Math.max(restTotal, left, 1)) * 100} className="mt-3 h-1" />
            </section>
          )}
          <Button size="lg" variant={nextSetId ? 'solid' : 'primary'} className="w-full sm:hidden" onClick={() => void finish()}>
            Finish workout
          </Button>
        </div>
      </div>

      {picker && sessionId && (
        <ExercisePicker
          onClose={() => setPicker(null)}
          onSelect={async (id) => {
            if (picker.mode === 'add') await api.post(`/api/sessions/${sessionId}/exercises`, { exercise_id: id })
            else if (picker.exerciseId) await api.post(`/api/sessions/${sessionId}/exercises/${picker.exerciseId}/replace`, { exercise_id: id })
            setPicker(null)
            await reload()
          }}
        />
      )}
    </div>
  )
}

function ExerciseBlock({
  ex,
  unit,
  nextSetId,
  onChangeSet,
  onComplete,
  onUndo,
  onSkipSet,
  onAddSet,
  onRemoveSet,
  onCardio,
  onSkipEx,
  onReplace,
  onAcceptSuggestion,
  onIgnoreSuggestion,
}: {
  ex: PerformedExercise
  unit: string
  /** The set to do next in the whole workout. It carries the lime button. */
  nextSetId?: number
  onChangeSet: (set: PerformedSet, patch: Partial<PerformedSet>) => void
  onComplete: (set: PerformedSet) => void
  onUndo: (set: PerformedSet) => void
  onSkipSet: (set: PerformedSet) => void
  onAddSet: () => void
  onRemoveSet: (set: PerformedSet) => void
  onCardio: (body: Record<string, unknown>) => void
  onSkipEx: () => void
  onReplace: () => void
  onAcceptSuggestion: () => void
  onIgnoreSuggestion: () => void
}) {
  const type = ex.exercise?.exercise_type || 'strength'
  const isCardio = type === 'cardio' || type === 'timed' || type === 'distance'
  const current = ex.sets.find((s) => !s.completed && !s.skipped)
  const done = ex.sets.filter((s) => s.completed).length

  const cell = 'h-12 px-0.5 text-center text-base font-medium sm:text-base'
  const columns = 'grid grid-cols-[minmax(3.25rem,1fr)_4rem_3.25rem_3.25rem_3rem] items-center gap-1.5 sm:grid-cols-[1fr_5.5rem_5rem_5rem_3rem] sm:gap-2'

  return (
    <Card className={cn('px-3 py-4 sm:p-5', ex.skipped && 'opacity-50')}>
      <div className="mb-3 flex items-start gap-3">
        <ExerciseImage
          src={ex.exercise?.thumbnail || ex.exercise?.images?.[0]}
          alt={ex.exercise?.name || ''}
          size={56}
          className="h-14 w-14 shrink-0 rounded-control"
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] leading-tight font-semibold tracking-[-0.02em]">{ex.exercise?.name}</h2>
          <p className="tabular mt-1 text-[13px] text-muted">
            {isCardio ? titleCase(type) : current ? `Set ${current.set_number} of ${ex.sets.length}` : `${done} of ${ex.sets.length} sets done`}
          </p>
        </div>
        <div className="-mt-1.5 -mr-1.5 flex">
          <IconButton label={`Replace ${ex.exercise?.name || 'exercise'}`} className="w-10" onClick={onReplace}>
            <ArrowLeftRight size={17} />
          </IconButton>
          {ex.skipped ? (
            <Button variant="ghost" className="px-2" onClick={onSkipEx}>Unskip</Button>
          ) : (
            <IconButton label={`Skip ${ex.exercise?.name || 'exercise'}`} className="w-10" onClick={onSkipEx}>
              <SkipForward size={17} />
            </IconButton>
          )}
        </div>
      </div>

      {ex.notes && <p className="mb-3 text-sm leading-relaxed whitespace-pre-line text-ink-2">{ex.notes}</p>}

      {ex.suggestion && ex.suggestion.status === 'pending' && (
        <div className="mb-4 rounded-control border border-line bg-bg-overlay p-3 text-sm">
          <div className="font-medium">
            Next time, try {formatNumber(ex.suggestion.suggested_weight)} {unit}
          </div>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">{ex.suggestion.reason}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="solid" onClick={onAcceptSuggestion}>Accept</Button>
            <Button size="sm" variant="ghost" onClick={onIgnoreSuggestion}>Ignore</Button>
          </div>
        </div>
      )}

      {isCardio ? (
        <CardioBlock ex={ex} onCardio={onCardio} />
      ) : (
        <div>
          <div className={cn(columns, 'pb-1.5 text-[11px] font-medium text-muted')}>
            <span className="pl-2">Target</span>
            <span className="text-center">{type === 'bodyweight' ? `+ ${unit}` : unit}</span>
            <span className="text-center">Reps</span>
            <span className="text-center">RPE</span>
            <span />
          </div>
          <div className="space-y-1.5">
            {ex.sets.map((set) => {
              const prev = ex.previous_sets.find((p) => p.set_number === set.set_number)
              const isNext = set.id === nextSetId
              return (
                <div
                  key={set.id}
                  className={cn(columns, 'relative rounded-control py-1', isNext && 'bg-bg-overlay', set.skipped && 'opacity-45')}
                >
                  <div className="tabular min-w-0 pl-2 text-xs leading-snug">
                    <div className={cn('font-medium', set.completed && 'text-muted')} title={set.target_effort || undefined}>
                      {set.skipped ? 'Skipped' : (
                        <>
                          {set.max_reps && set.max_reps !== set.target_reps && set.min_reps === set.target_reps ? `${set.min_reps}–${set.max_reps}` : (set.target_reps ?? '—')}
                          {set.target_rpe ? `, RPE ${set.target_rpe}` : ' reps'}
                        </>
                      )}
                    </div>
                    <div className="truncate text-muted">
                      <span className="hidden sm:inline">Last </span>
                      {prev ? `${formatNumber(prev.weight)}×${prev.reps ?? '—'}` : 'First'}
                    </div>
                  </div>
                  {type !== 'bodyweight' ? (
                    <Input
                      className={cell}
                      inputMode="decimal"
                      value={set.weight ?? ''}
                      onChange={(e) => onChangeSet(set, { weight: e.target.value === '' ? null : Number(e.target.value) })}
                      aria-label={`Set ${set.set_number} weight`}
                    />
                  ) : (
                    <Input
                      className={cell}
                      inputMode="decimal"
                      placeholder="0"
                      value={set.added_weight ?? ''}
                      onChange={(e) => onChangeSet(set, { added_weight: e.target.value === '' ? null : Number(e.target.value) })}
                      aria-label={`Set ${set.set_number} added weight`}
                    />
                  )}
                  <Input
                    className={cell}
                    inputMode="numeric"
                    value={set.reps ?? ''}
                    onChange={(e) => onChangeSet(set, { reps: e.target.value === '' ? null : Number(e.target.value) })}
                    aria-label={`Set ${set.set_number} reps`}
                  />
                  <Input
                    className={cell}
                    inputMode="decimal"
                    value={set.rpe ?? ''}
                    onChange={(e) => onChangeSet(set, { rpe: e.target.value === '' ? null : Number(e.target.value) })}
                    aria-label={`Set ${set.set_number} RPE`}
                  />
                  {set.completed ? (
                    <button
                      type="button"
                      className="grid h-12 w-12 place-items-center rounded-control"
                      onClick={() => onUndo(set)}
                      aria-label={`Undo set ${set.set_number}`}
                    >
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-data text-bg-raised">
                        <Check size={16} strokeWidth={3} />
                      </span>
                    </button>
                  ) : (
                    <Button
                      variant={isNext ? 'primary' : 'secondary'}
                      className="h-12 w-12 px-0"
                      onClick={() => onComplete(set)}
                      aria-label={`Complete set ${set.set_number}`}
                    >
                      <Check size={20} strokeWidth={isNext ? 2.75 : 2} className={isNext ? undefined : 'text-muted'} />
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
          <div className="mt-3 flex gap-1">
            <Button size="sm" variant="secondary" onClick={onAddSet}>
              <Plus size={15} /> Add set
            </Button>
            {current && (
              <Button size="sm" variant="ghost" onClick={() => onSkipSet(current)}>
                Skip set
              </Button>
            )}
            {ex.sets.length > 1 && (
              <Button size="sm" variant="ghost" onClick={() => onRemoveSet(ex.sets[ex.sets.length - 1])}>
                Remove set
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}

function CardioBlock({ ex, onCardio }: { ex: PerformedExercise; onCardio: (body: Record<string, unknown>) => void }) {
  const cardio = ex.cardio
  const [duration, setDuration] = useState(String(cardio?.duration_seconds ? Math.round((cardio.duration_seconds || 0) / 60) : cardio?.target_duration_seconds ? Math.round((cardio.target_duration_seconds || 0) / 60) : ''))
  const [distance, setDistance] = useState(String(cardio?.distance_m ? (cardio.distance_m || 0) / 1000 : ''))
  const [calories, setCalories] = useState(String(cardio?.calories ?? ''))
  const [hr, setHr] = useState(String(cardio?.avg_hr ?? ''))
  const [resistance, setResistance] = useState(cardio?.resistance ?? '')
  const [rpe, setRpe] = useState(String(cardio?.rpe ?? ''))
  const type = ex.exercise?.exercise_type

  return (
    <div className="space-y-3">
      <div className="text-sm text-muted">
        Target:{' '}
        {[
          cardio?.target_duration_seconds && formatDuration(cardio.target_duration_seconds),
          cardio?.target_distance_m && `${formatNumber(cardio.target_distance_m / 1000, 2)} km`,
          cardio?.target_effort,
        ].filter(Boolean).join(' · ') || '—'}
        {ex.previous_cardio?.duration_seconds ? ` · Last ${formatDuration(ex.previous_cardio.duration_seconds)}` : ''}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Duration (min)">
          <Input value={duration} inputMode="decimal" onChange={(e) => setDuration(e.target.value)} className="h-12 text-base sm:text-base" />
        </Field>
        {(type === 'distance' || type === 'cardio') && (
          <Field label="Distance (km)">
            <Input value={distance} inputMode="decimal" onChange={(e) => setDistance(e.target.value)} className="h-12 text-base sm:text-base" />
          </Field>
        )}
        <Field label="Calories">
          <Input value={calories} inputMode="decimal" onChange={(e) => setCalories(e.target.value)} className="h-12 text-base sm:text-base" />
        </Field>
        <Field label="Avg HR">
          <Input value={hr} inputMode="numeric" onChange={(e) => setHr(e.target.value)} className="h-12 text-base sm:text-base" />
        </Field>
        <Field label="Resistance">
          <Input value={resistance} onChange={(e) => setResistance(e.target.value)} className="h-12 text-base sm:text-base" />
        </Field>
        <Field label="RPE">
          <Input value={rpe} inputMode="decimal" onChange={(e) => setRpe(e.target.value)} className="h-12 text-base sm:text-base" />
        </Field>
      </div>
      {distance && duration && (
        <p className="text-sm text-muted">
          Pace {formatPace((Number(duration) * 60) / Math.max(Number(distance), 0.001))}
        </p>
      )}
      <Button
        size="lg"
        variant="solid"
        className="w-full"
        onClick={() =>
          onCardio({
            duration_seconds: duration ? Math.round(Number(duration) * 60) : null,
            distance_m: distance ? Number(distance) * 1000 : null,
            calories: calories ? Number(calories) : null,
            avg_hr: hr ? Number(hr) : null,
            resistance: resistance || null,
            rpe: rpe ? Number(rpe) : null,
            completed: true,
          })
        }
      >
        {cardio?.completed ? 'Update cardio' : 'Complete cardio'}
      </Button>
    </div>
  )
}
