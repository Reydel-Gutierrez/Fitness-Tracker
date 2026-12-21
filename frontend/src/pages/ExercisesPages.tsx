import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { Button, Card, Field, Input, Loading, Metric, Page, PageHeader, SectionTitle, Select, Textarea } from '@/components/ui'
import { api } from '@/lib/api'
import type { Exercise } from '@/types'
import { EXERCISE_TYPES } from '@/types'
import { ExerciseBrowser } from '@/features/exercises/ExercisePicker'
import { ExerciseImage } from '@/features/exercises/ExerciseImage'
import { cn, formatNumber, titleCase } from '@/lib/utils'

function galleryThumb(src: string, thumbnail?: string | null, index?: number) {
  if (index === 0 && thumbnail) return thumbnail
  if (src.includes('/thumbs/')) return src
  return src.replace('/media/exercises/', '/media/exercises/thumbs/')
}

const back = 'mb-5 inline-flex h-9 items-center gap-1.5 text-sm text-muted hover:text-ink'

export function ExercisesPage() {
  const nav = useNavigate()
  return (
    <Page className="flex h-[calc(100svh-var(--nav-h)-var(--safe-top))] max-w-4xl flex-col pb-0 lg:pb-0">
      <PageHeader title="Exercises">
        <Button variant="secondary" size="sm" onClick={() => nav('/exercises/new')}>
          <Plus size={16} /> New exercise
        </Button>
      </PageHeader>
      <ExerciseBrowser linkToDetail />
    </Page>
  )
}

export function ExerciseFormPage() {
  const [name, setName] = useState('')
  const [type, setType] = useState('cardio')
  const [muscles, setMuscles] = useState('')
  const [equipment, setEquipment] = useState('')
  const [instructions, setInstructions] = useState('')
  const [notes, setNotes] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [savedId, setSavedId] = useState<number | null>(null)

  async function save() {
    const res = await api.post<Exercise>('/api/exercises', {
      name,
      exercise_type: type,
      primary_muscles: muscles.split(',').map((s) => s.trim()).filter(Boolean),
      equipment: equipment.split(',').map((s) => s.trim()).filter(Boolean),
      instructions,
      notes,
    })
    if (image) {
      const body = new FormData()
      body.append('file', image)
      await api.postForm(`/api/exercises/${res.id}/image`, body)
    }
    setSavedId(res.id)
  }

  return (
    <Page className="max-w-xl">
      <Link to="/exercises" className={back}><ArrowLeft size={16} /> Exercises</Link>
      <PageHeader title="New exercise" />
      <div className="space-y-4">
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Peloton Ride" /></Field>
        <Field label="Type">
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            {EXERCISE_TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}
          </Select>
        </Field>
        <Field label="Primary muscles (comma separated)"><Input value={muscles} onChange={(e) => setMuscles(e.target.value)} /></Field>
        <Field label="Equipment (comma separated)"><Input value={equipment} onChange={(e) => setEquipment(e.target.value)} /></Field>
        <Field label="Instructions"><Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} /></Field>
        <Field label="Notes"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <Field label="Image (optional)">
          <Input className="py-2.5 text-sm file:mr-3 file:font-medium file:text-ink" type="file" accept="image/*" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
        </Field>
        <Button size="lg" className="w-full" onClick={() => void save()}>Save exercise</Button>
        {savedId && (
          <p role="status" className="text-sm text-muted">
            Saved. <Link to={`/exercises/${savedId}`} className="font-medium text-ink underline underline-offset-4">Open exercise</Link>
          </p>
        )}
      </div>
    </Page>
  )
}

export function ExerciseDetailPage() {
  const { id } = useParams()
  const [active, setActive] = useState(0)
  const { data } = useQuery({
    queryKey: ['exercise', id],
    queryFn: () => api.get<Exercise & { stats: { history: unknown[]; prs: { weight: number | null; e1rm: number | null }; weight_unit?: string } }>(`/api/exercises/${id}`),
  })
  if (!data) return <Loading />
  const images = data.images || []
  const current = images[Math.min(active, Math.max(images.length - 1, 0))] || null
  const facts = [titleCase(data.exercise_type), titleCase(data.difficulty), ...(data.equipment || []).map(titleCase)].filter(Boolean)
  return (
    <Page>
      <Link to="/exercises" className={back}><ArrowLeft size={16} /> Exercises</Link>
      <PageHeader title={data.name} eyebrow={facts.join(' · ')} />
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr] lg:items-start">
        <div>
          <ExerciseImage src={current} alt={data.name} variant="hero" />
          {images.length > 1 && (
            <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto p-0.5">
              {images.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  aria-label={`Show image ${i + 1}`}
                  aria-pressed={i === active}
                  className={cn('shrink-0 rounded-control opacity-60 transition hover:opacity-100', i === active && 'opacity-100 ring-2 ring-ink')}
                  onClick={() => setActive(i)}
                >
                  <ExerciseImage src={galleryThumb(src, data.thumbnail, i)} alt="" size={56} className="h-14 w-14 rounded-control" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-4">
          {data.stats && (
            <Card className="grid grid-cols-2 gap-4">
              <Metric label="Best weight" value={formatNumber(data.stats.prs?.weight)} unit={data.stats.prs?.weight != null ? data.stats.weight_unit : undefined} />
              <Metric label="Est. 1RM" value={formatNumber(data.stats.prs?.e1rm)} unit={data.stats.prs?.e1rm != null ? data.stats.weight_unit : undefined} />
            </Card>
          )}
          <Card>
            <SectionTitle>Muscles</SectionTitle>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-6">
                <dt className="text-muted">Primary</dt>
                <dd className="text-right font-medium">{(data.primary_muscles || []).map(titleCase).join(', ') || '—'}</dd>
              </div>
              <div className="flex justify-between gap-6">
                <dt className="text-muted">Secondary</dt>
                <dd className="text-right">{(data.secondary_muscles || []).map(titleCase).join(', ') || '—'}</dd>
              </div>
            </dl>
          </Card>
        </div>
        {(data.instructions || []).length > 0 && (
          <Card className="lg:col-span-2">
            <SectionTitle>How to do it</SectionTitle>
            <ol className="max-w-prose space-y-3 text-[15px] leading-relaxed text-ink-2">
              {data.instructions.map((line, i) => (
                <li key={i} className="grid grid-cols-[1.5rem_1fr]">
                  <span className="tabular text-muted">{i + 1}</span>
                  {line}
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>
    </Page>
  )
}
