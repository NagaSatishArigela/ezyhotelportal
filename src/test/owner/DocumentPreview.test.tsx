import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FilePreview } from '@/components/shared/FilePreview'
import { documentApiPath, isProtectedDocumentUrl } from '@/lib/api/documents'
import { useAuthStore } from '@/store/auth.store'
import { usePropertyStore } from '@/store/property.store'
import { server } from '../mocks/server'

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:kyc-doc')
  URL.revokeObjectURL = vi.fn()
  useAuthStore.setState({ token: 'tok-owner-123' })
})
afterEach(() => {
  useAuthStore.setState({ token: null })
  usePropertyStore.getState().reset()
})

describe('protected KYC documents', () => {
  it('fetches the document with the bearer token and previews it through an object URL', async () => {
    let auth: string | null = null
    let path = ''
    server.use(
      http.get('/api/uploads/documents/:pid/:file', ({ request }) => {
        auth = request.headers.get('authorization')
        path = new URL(request.url).pathname
        return new HttpResponse(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), { headers: { 'Content-Type': 'application/pdf' } })
      }),
    )
    const user = userEvent.setup()
    // Stored URL names another host: only its /uploads/documents/ path goes to our API.
    render(<FilePreview src="https://files.example.com/uploads/documents/prop-1/pan-card.pdf" name="PAN card" isPdf />)

    await user.click(screen.getByRole('button', { name: 'Preview PAN card' }))

    await waitFor(() => expect(screen.getByLabelText('PAN card', { selector: 'object' })).toHaveAttribute('data', 'blob:kyc-doc'))
    expect(auth).toBe('Bearer tok-owner-123')
    expect(path).toBe('/api/uploads/documents/prop-1/pan-card.pdf')
    expect(URL.createObjectURL).toHaveBeenCalledOnce()
  })

  it('says so when the server refuses the document', async () => {
    server.use(http.get('/api/uploads/documents/:pid/:file', () => HttpResponse.json({ success: false, statusCode: 403, error: 'Forbidden' }, { status: 403 })))
    const user = userEvent.setup()
    render(<FilePreview src="/uploads/documents/prop-1/cheque.png" name="Cancelled cheque" />)

    await user.click(screen.getByRole('button', { name: 'Preview Cancelled cheque' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be opened')
  })

  it('keeps plain URLs for photos and fetches nothing', async () => {
    let calls = 0
    server.use(http.get('*', () => { calls += 1; return HttpResponse.json({}) }))
    const user = userEvent.setup()
    render(<FilePreview src="https://files.example.com/uploads/photos/prop-1/lobby.jpg" name="Lobby photo" />)

    await user.click(screen.getByRole('button', { name: 'Preview Lobby photo' }))
    expect(screen.getByRole('img', { name: 'Lobby photo' })).toHaveAttribute('src', 'https://files.example.com/uploads/photos/prop-1/lobby.jpg')
    expect(calls).toBe(0)
  })

  it('recognises document URLs and keeps only their API path', () => {
    expect(isProtectedDocumentUrl('https://x.example/uploads/documents/p/a.pdf')).toBe(true)
    expect(isProtectedDocumentUrl('/uploads/photos/p/a.jpg')).toBe(false)
    expect(isProtectedDocumentUrl('blob:http://localhost/abc')).toBe(false)
    expect(documentApiPath('https://evil.example/x/uploads/documents/p/a.pdf?v=2')).toBe('/uploads/documents/p/a.pdf?v=2')
  })

  it('never fetches a KYC document for a manager of the active property', async () => {
    let calls = 0
    server.use(http.get('/api/uploads/documents/:pid/:file', () => { calls += 1; return new HttpResponse(new Blob(['x'])) }))
    usePropertyStore.getState().setProperties([{ id: 'prop-1', name: 'Sample', city: null, status: 'approved', role: 'MANAGER', submissionRef: null }])
    const user = userEvent.setup()
    render(<FilePreview src="/uploads/documents/prop-1/pan-card.pdf" name="PAN card" isPdf />)
    await user.click(screen.getByRole('button', { name: 'Preview PAN card' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be opened')
    expect(calls).toBe(0)
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })
})
