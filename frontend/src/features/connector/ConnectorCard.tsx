import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button, Card, ErrorNote, Field, Input, SectionTitle } from '@/components/ui'
import { api } from '@/lib/api'

type ConnectorKey = { id: number; name: string; hint: string; created_at: string; last_used_at: string | null }
type NewKey = ConnectorKey & { key: string }

const QUERY = ['connector-keys']

const day = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' })

/** Create and remove the keys that let an outside assistant read and add data. */
export function ConnectorCard() {
  const client = useQueryClient()
  const keys = useQuery({ queryKey: QUERY, queryFn: () => api.get<ConnectorKey[]>('/api/connector-keys') })
  const [created, setCreated] = useState<NewKey | null>(null)
  const [removing, setRemoving] = useState<number | null>(null)
  const [copied, setCopied] = useState(false)

  const create = useMutation({
    mutationFn: () =>
      api.post<NewKey>('/api/connector-keys', {
        name: 'Muse',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    onSuccess: (key) => {
      setCreated(key)
      setCopied(false)
      return client.invalidateQueries({ queryKey: QUERY })
    },
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/api/connector-keys/${id}`),
    onSuccess: (_, id) => {
      setRemoving(null)
      if (created?.id === id) setCreated(null)
      return client.invalidateQueries({ queryKey: QUERY })
    },
  })
  const error = keys.error || create.error || remove.error

  async function copy(key: string) {
    // The clipboard is only available over HTTPS or on localhost. The field can always be selected.
    try {
      await navigator.clipboard.writeText(key)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Card>
      <SectionTitle>Muse</SectionTitle>
      <p className="text-sm leading-relaxed text-muted">
        A key lets Muse read your reports and add meals, measurements, check-ins and workouts. It can’t edit or delete
        anything. What Muse reads is sent to Meta.
      </p>

      {created && (
        <div className="mt-4 rounded-control border border-line-strong p-3">
          <Field label="Your new key">
            <Input readOnly value={created.key} onFocus={(e) => e.target.select()} />
          </Field>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="solid" size="sm" onClick={() => void copy(created.key)}>
              {copied ? 'Copied' : 'Copy key'}
            </Button>
            <span className="text-[13px] text-muted">It won’t be shown again.</span>
          </div>
        </div>
      )}

      {!!keys.data?.length && (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {keys.data.map((key) => (
            <li key={key.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0 text-sm">
                <div className="truncate font-medium">
                  {key.name} <span className="tabular text-muted">····{key.hint}</span>
                </div>
                <div className="text-[13px] text-muted">
                  {key.last_used_at ? `Last used ${day(key.last_used_at)}` : `Created ${day(key.created_at)}, not used yet`}
                </div>
              </div>
              {removing === key.id ? (
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setRemoving(null)}>Keep</Button>
                  <Button variant="danger" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(key.id)}>
                    Turn off now
                  </Button>
                </div>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => setRemoving(key.id)}>Turn off</Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 space-y-3">
        <Button variant="secondary" disabled={create.isPending} onClick={() => create.mutate()}>Create a key</Button>
        {error && <ErrorNote>{error.message}</ErrorNote>}
      </div>
    </Card>
  )
}
