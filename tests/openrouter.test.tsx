import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { SAMPLE_DOCS } from '../src/data/seedDocs'
import { SCENARIOS } from '../src/data/scenarios'
import { newConversation, processUserMessage } from '../src/engine/conversation'
import { buildIndex } from '../src/engine/kb'
import { OPENROUTER_URL, callOpenRouter, createProvider } from '../src/engine/providers'
import { DEFAULT_SETTINGS } from '../src/lib/storage'

const KEY = 'sk-or-test-not-a-real-key'
const index = buildIndex(SAMPLE_DOCS)

function okResponse(content: string) {
  return new Response(JSON.stringify({ id: 'gen-1', model: 'some/free-model', choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}
function errorResponse(status: number, message: string) {
  return new Response(JSON.stringify({ error: { code: status, message } }), { status, headers: { 'Content-Type': 'application/json' } })
}

let fetchMock: ReturnType<typeof vi.fn>
beforeEach(() => {
  localStorage.clear()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('callOpenRouter', () => {
  const settings = { openrouterApiKey: `  ${KEY} `, openrouterModel: '' }
  const msgs = [{ role: 'user' as const, content: 'hello' }]

  it('posts an OpenAI-style chat completion with a bearer key and the free default model', async () => {
    fetchMock.mockResolvedValue(okResponse('Hi there'))
    await expect(callOpenRouter(settings, 'SYSTEM', msgs)).resolves.toBe('Hi there')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(OPENROUTER_URL)
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe(`Bearer ${KEY}`)
    const body = JSON.parse(init.body)
    expect(body.model).toBe('openrouter/free')
    expect(body.messages[0]).toEqual({ role: 'system', content: 'SYSTEM' })
    expect(body.messages[1]).toEqual({ role: 'user', content: 'hello' })
  })

  it('refuses to call without a key', async () => {
    await expect(callOpenRouter({ openrouterApiKey: ' ', openrouterModel: 'x' }, 's', msgs)).rejects.toThrow(/No OpenRouter API key/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    [401, /rejected the API key/],
    [402, /no credits left/],
    [404, /could not find that model/],
    [429, /rate limit/],
    [503, /No OpenRouter provider/],
  ])('maps HTTP %i to a clear message', async (status, pattern) => {
    fetchMock.mockResolvedValue(errorResponse(status, 'upstream detail'))
    const err = await callOpenRouter(settings, 's', msgs).catch((e: Error) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).toMatch(pattern)
    expect((err as Error).message).not.toContain(KEY)
  })

  it('treats an error body sent with HTTP 200 as a failure', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { code: 502, message: 'provider down' } }), { status: 200 }))
    await expect(callOpenRouter(settings, 's', msgs)).rejects.toThrow(/No OpenRouter provider/)
  })

  it('reports network failures without leaking the key', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(callOpenRouter(settings, 's', msgs)).rejects.toThrow(/couldn't complete the request to OpenRouter/)
    expect(log.mock.calls.flat().join(' ')).not.toContain(KEY)
  })
})

describe('OpenRouter provider keeps the grounding and escalation rules', () => {
  const provider = createProvider({ ...DEFAULT_SETTINGS, provider: 'openrouter', openrouterApiKey: KEY })

  it('sends only retrieved doc sections and cites them', async () => {
    fetchMock.mockResolvedValue(okResponse('1. Check the SIP server address (Desk Phone Provisioning › Register Failed).'))
    const s = SCENARIOS.find((x) => x.id === 'yealink')!
    const { state } = await processUserMessage(newConversation(s.category), s.prompt, { index, provider })
    const reply = state.messages.at(-1)!
    expect(reply.provider).toBe('OpenRouter · openrouter/free')
    expect(reply.citations?.[0].heading).toMatch(/Register Failed/)
    const system = JSON.parse(fetchMock.mock.calls[0][1].body).messages[0].content as string
    expect(system).toContain('Answer ONLY from the help-doc sections below')
    expect(system).toContain('Register Failed')
  })

  it('escalates a refund request without calling OpenRouter', async () => {
    const s = SCENARIOS.find((x) => x.id === 'refund')!
    const { state } = await processUserMessage(newConversation(s.category), s.prompt, { index, provider })
    expect(state.status).toBe('escalated')
    expect(state.decision?.ruleId).toBe('refund')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('falls back to Offline Demo Mode with a notice when the call fails', async () => {
    fetchMock.mockResolvedValue(errorResponse(401, 'No auth credentials found'))
    const s = SCENARIOS.find((x) => x.id === 'yealink')!
    const { state } = await processUserMessage(newConversation(s.category), s.prompt, { index, provider })
    const reply = state.messages.at(-1)!
    expect(reply.provider).toBe('Offline Demo Mode')
    expect(reply.notice).toMatch(/OpenRouter · openrouter\/free call failed \(OpenRouter rejected the API key/)
    expect(reply.steps?.length).toBeGreaterThan(0)
  })
})

describe('OpenRouter settings modal', () => {
  function openOpenRouter() {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /AI provider/ }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('radio', { name: /OpenRouter/ }))
    return dialog
  }

  it('masks the key, explains local storage, and needs a key before saving', () => {
    const dialog = openOpenRouter()
    const key = within(dialog).getByLabelText('OpenRouter API key') as HTMLInputElement
    expect(key.type).toBe('password')
    expect((within(dialog).getByLabelText('Model id') as HTMLInputElement).value).toBe('openrouter/free')
    expect(within(dialog).getByTestId('openrouter-panel').textContent).toMatch(/stored only in this browser's localStorage/)
    expect((within(dialog).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    expect((within(dialog).getByRole('button', { name: /Test connection/ }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(key, { target: { value: KEY } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show key' }))
    expect(key.type).toBe('text')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hide key' }))
    expect(key.type).toBe('password')
    expect((within(dialog).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('tests the connection, saves to localStorage and clears the key', async () => {
    fetchMock.mockResolvedValue(okResponse('OK'))
    const dialog = openOpenRouter()
    fireEvent.change(within(dialog).getByLabelText('OpenRouter API key'), { target: { value: KEY } })
    fireEvent.click(within(dialog).getByRole('button', { name: /Test connection/ }))
    await waitFor(() => expect(within(dialog).getByText(/Connected\. Model replied: "OK"/)).toBeTruthy())

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    let saved = JSON.parse(localStorage.getItem('deflectflow:v1:settings')!)
    expect(saved.provider).toBe('openrouter')
    expect(saved.openrouterApiKey).toBe(KEY)
    expect(screen.getByRole('button', { name: /AI provider/ }).textContent).toContain('OpenRouter')

    fireEvent.click(screen.getByRole('button', { name: /AI provider/ }))
    const again = screen.getByRole('dialog')
    expect(within(again).getByTestId('openrouter-key-state').textContent).toMatch(/A key is saved in this browser/)
    fireEvent.click(within(again).getByRole('button', { name: 'Clear key' }))
    saved = JSON.parse(localStorage.getItem('deflectflow:v1:settings')!)
    expect(saved.openrouterApiKey).toBe('')
    expect(saved.provider).toBe('offline')
    expect(within(again).getByTestId('openrouter-key-state').textContent).toMatch(/Key removed from this browser/)
    expect((within(again).getByLabelText('OpenRouter API key') as HTMLInputElement).value).toBe('')
  })

  it('shows a clear error when the key is rejected, and Esc closes the modal', async () => {
    fetchMock.mockResolvedValue(errorResponse(401, 'No auth credentials found'))
    const dialog = openOpenRouter()
    fireEvent.change(within(dialog).getByLabelText('OpenRouter API key'), { target: { value: 'sk-or-wrong' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /Test connection/ }))
    await waitFor(() => expect(within(dialog).getByRole('status').textContent).toMatch(/rejected the API key \(401\)/))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem('deflectflow:v1:settings')).not.toContain('sk-or-wrong')
  })
})
