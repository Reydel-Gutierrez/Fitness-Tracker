import { useState } from 'react'
import { Check } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button, Chip, ErrorNote, Field, Input, Segmented, Select, Textarea } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'
import { api } from '@/lib/api'
import { WEEKDAYS_FULL, cn } from '@/lib/utils'
import { EQUIPMENT, EXPERIENCE, GOALS } from '@/types'

const STEPS = ['About you', 'Your goal', 'How you train']
const LOCATIONS = ['Gym', 'Home', 'Outdoor', 'Peloton / stationary bike']

export function OnboardingPage() {
  const { profile, refresh } = useAuth()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [name, setName] = useState(profile?.user.name || '')
  const [dob, setDob] = useState('')
  const [sex, setSex] = useState('')
  const [height, setHeight] = useState('')
  const [weight, setWeight] = useState('')
  const [bf, setBf] = useState('')
  const [goal, setGoal] = useState('general_fitness')
  const [targetWeight, setTargetWeight] = useState('')
  const [experience, setExperience] = useState('beginner')
  const [days, setDays] = useState(4)
  const [preferred, setPreferred] = useState<number[]>([0, 1, 3, 5])
  const [duration, setDuration] = useState(60)
  const [locations, setLocations] = useState<string[]>(['Gym'])
  const [equipment, setEquipment] = useState<string[]>(['Barbell', 'Dumbbells'])
  const [limitations, setLimitations] = useState('')
  const [weightUnit, setWeightUnit] = useState(profile?.weight_unit || 'lb')
  const [lengthUnit, setLengthUnit] = useState(profile?.length_unit || 'in')
  const [error, setError] = useState('')

  function toggle(list: string[], value: string, set: (v: string[]) => void) {
    set(list.includes(value) ? list.filter((x) => x !== value) : [...list, value])
  }

  async function finish() {
    setError('')
    try {
      await api.put('/api/profile', {
        name,
        date_of_birth: dob || null,
        sex: sex || null,
        height: height ? Number(height) : null,
        primary_goal: goal,
        target_weight: targetWeight ? Number(targetWeight) : null,
        experience,
        days_per_week: days,
        preferred_days: preferred,
        typical_duration_minutes: duration,
        available_locations: locations,
        available_equipment: equipment,
        limitations: limitations || null,
        weight_unit: weightUnit,
        length_unit: lengthUnit,
        onboarding_completed: true,
      })
      if (weight) {
        await api.post('/api/body', { weight: Number(weight), body_fat_pct: bf ? Number(bf) : null })
      }
      await refresh()
      nav('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 pt-6 pb-10 lg:px-8 lg:pt-12">
      <div className="mb-8 grid grid-cols-3 gap-1.5" aria-hidden="true">
        {STEPS.map((title, i) => (
          <span key={title} className={cn('h-1 rounded-full', i <= step ? 'bg-ink' : 'bg-line-strong')} />
        ))}
      </div>
      <p className="eyebrow">Step {step + 1} of 3</p>
      <h1 className="mt-2 mb-8 text-[2rem] leading-none font-semibold tracking-[-0.03em]">{STEPS[step]}</h1>
      {step === 0 && (
        <div className="space-y-5">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Date of birth">
            <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </Field>
          <Field label="Sex (optional)">
            <Select value={sex} onChange={(e) => setSex(e.target.value)}>
              <option value="">Prefer not to say</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Weight unit">
              <Select value={weightUnit} onChange={(e) => setWeightUnit(e.target.value)}>
                <option value="lb">lb</option>
                <option value="kg">kg</option>
              </Select>
            </Field>
            <Field label="Length unit">
              <Select value={lengthUnit} onChange={(e) => setLengthUnit(e.target.value)}>
                <option value="in">inches</option>
                <option value="cm">cm</option>
              </Select>
            </Field>
          </div>
          <Field label={`Height (${lengthUnit})`}>
            <Input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />
          </Field>
          <Field label={`Current weight (${weightUnit})`}>
            <Input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </Field>
          <Field label="Body fat % (optional)">
            <Input inputMode="decimal" value={bf} onChange={(e) => setBf(e.target.value)} />
          </Field>
        </div>
      )}
      {step === 1 && (
        <div className="space-y-5">
          <Field group label="Primary goal">
            <div className="grid grid-cols-1 gap-2">
              {GOALS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={goal === g.id}
                  onClick={() => setGoal(g.id)}
                  className={cn(
                    'flex h-13 items-center justify-between rounded-control border border-line-strong bg-bg-raised px-4 text-left text-[15px] text-ink-2 transition hover:bg-bg-overlay',
                    goal === g.id && 'border-ink font-medium text-ink ring-1 ring-ink ring-inset',
                  )}
                >
                  {g.label}
                  {goal === g.id && <Check size={18} />}
                </button>
              ))}
            </div>
          </Field>
          <Field label={`Target weight (${weightUnit}, optional)`}>
            <Input inputMode="decimal" value={targetWeight} onChange={(e) => setTargetWeight(e.target.value)} />
          </Field>
          <Field group label="Training experience">
            <Segmented label="Training experience" options={EXPERIENCE} value={experience} onChange={setExperience} />
          </Field>
        </div>
      )}
      {step === 2 && (
        <div className="space-y-5">
          <Field label="Days per week">
            <Input type="number" min={1} max={7} value={days} onChange={(e) => setDays(Number(e.target.value))} />
          </Field>
          <Field group label="Preferred training days">
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS_FULL.map((d, i) => (
                <Chip
                  key={d}
                  selected={preferred.includes(i)}
                  onClick={() => setPreferred(preferred.includes(i) ? preferred.filter((x) => x !== i) : [...preferred, i])}
                >
                  {d.slice(0, 3)}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label="Typical workout duration (minutes)">
            <Input type="number" value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
          </Field>
          <Field group label="Locations">
            <div className="flex flex-wrap gap-2">
              {LOCATIONS.map((x) => (
                <Chip key={x} selected={locations.includes(x)} onClick={() => toggle(locations, x, setLocations)}>
                  {x}
                </Chip>
              ))}
            </div>
          </Field>
          <Field group label="Equipment">
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT.map((x) => (
                <Chip key={x} selected={equipment.includes(x)} onClick={() => toggle(equipment, x, setEquipment)}>
                  {x}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label="Limitations or preferences (optional)">
            <Textarea value={limitations} onChange={(e) => setLimitations(e.target.value)} />
          </Field>
          <p className="text-[13px] text-muted">This is not medical advice. You control your own training and nutrition targets.</p>
        </div>
      )}
      {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="mt-8 flex gap-3">
        {step > 0 && (
          <Button size="lg" variant="secondary" onClick={() => setStep(step - 1)}>
            Back
          </Button>
        )}
        {step < 2 ? (
          <Button size="lg" className="flex-1" onClick={() => setStep(step + 1)}>
            Continue
          </Button>
        ) : (
          <Button size="lg" className="flex-1" onClick={() => void finish()}>
            Save and continue
          </Button>
        )}
      </div>
    </div>
  )
}
