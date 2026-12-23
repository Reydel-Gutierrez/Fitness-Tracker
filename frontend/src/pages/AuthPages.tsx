import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Logo } from '@/components/Logo'
import { Button, ErrorNote, Field, Input } from '@/components/ui'
import { useAuth } from '@/hooks/useAuth'

function AuthLayout({ title, intro, children, footer }: { title: string; intro: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-svh max-w-sm flex-col justify-center px-5 pt-[calc(2.5rem+var(--safe-top))] pb-[calc(2.5rem+var(--safe-bottom))]">
      <Logo size={44} />
      <h1 className="mt-8 text-[2.5rem] leading-none font-semibold tracking-[-0.04em]">{title}</h1>
      <p className="mt-3 mb-8 text-[15px] text-muted">{intro}</p>
      {children}
      <p className="mt-6 text-sm text-muted">{footer}</p>
    </div>
  )
}

const link = 'font-medium text-ink underline underline-offset-4'

export function LoginPage() {
  const { login } = useAuth()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      const profile = await login(email, password)
      nav(profile.onboarding_completed ? '/' : '/onboarding')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    }
  }

  return (
    <AuthLayout
      title="Fitness Tracker"
      intro="Sign in to continue training."
      footer={<>New here? <Link to="/register" className={link}>Create an account</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Email">
          <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Password">
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button className="w-full" size="lg" type="submit">
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}

export function RegisterPage() {
  const { register } = useAuth()
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      await register(name, email, password)
      nav('/onboarding')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register')
    }
  }

  return (
    <AuthLayout
      title="Create account"
      intro="Your data stays on this server."
      footer={<>Already have an account? <Link to="/login" className={link}>Sign in</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Name">
          <Input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="Email">
          <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Password (8 characters or more)">
          <Input type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button className="w-full" size="lg" type="submit">
          Create account
        </Button>
      </form>
    </AuthLayout>
  )
}
