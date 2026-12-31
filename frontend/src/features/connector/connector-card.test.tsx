import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { ConnectorCard } from './ConnectorCard'

const row = { id: 1, name: 'Muse', hint: 'wxyz', created_at: '2026-12-31T12:00:00Z', last_used_at: null }

describe('Muse key card', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows a new key once and asks before turning it off', async () => {
    let rows: (typeof row)[] = []
    const calls: string[] = []
    vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      calls.push(`${method} ${path}`)
      if (method === 'POST') {
        rows = [row]
        return new Response(JSON.stringify({ ...row, key: 'ftk_secret_wxyz' }))
      }
      if (method === 'DELETE') rows = []
      return new Response(JSON.stringify(method === 'GET' ? rows : { ok: true }))
    })
    const user = userEvent.setup()
    render(<QueryClientProvider client={new QueryClient()}><ConnectorCard /></QueryClientProvider>)

    await user.click(screen.getByRole('button', { name: 'Create a key' }))
    expect(await screen.findByLabelText('Your new key')).toHaveValue('ftk_secret_wxyz')

    await user.click(await screen.findByRole('button', { name: 'Turn off' }))
    expect(calls).not.toContain('DELETE /api/connector-keys/1')
    await user.click(screen.getByRole('button', { name: 'Turn off now' }))
    await waitFor(() => expect(screen.queryByText('····wxyz')).not.toBeInTheDocument())
    expect(calls).toContain('DELETE /api/connector-keys/1')
    expect(screen.queryByLabelText('Your new key')).not.toBeInTheDocument()
  })
})
