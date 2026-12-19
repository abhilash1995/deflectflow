import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../src/App'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('App smoke test (jsdom)', () => {
  it('seeds 8 sessions and shows the dashboard metrics', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Analytics/ }))
    expect(screen.getByTestId('metric-deflection').textContent).toBe('62.5%')
    expect(screen.getByTestId('metric-turns').textContent).toBe('1.8')
    expect(screen.getByTestId('gap-table').textContent).toContain('SAML SSO')
    expect(JSON.parse(localStorage.getItem('deflectflow:v1:sessions')!)).toHaveLength(8)
  })

  it('refund scenario escalates instantly and logs a live session', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /I need a refund for duplicate seats/ }))
    await waitFor(() => expect(screen.getByTestId('escalation-card')).toBeTruthy())
    expect(screen.getByText('Copy for Jira (Markdown)')).toBeTruthy()
    expect(screen.getAllByText(/P2 · High/).length).toBeGreaterThan(0)
    await waitFor(() => expect(JSON.parse(localStorage.getItem('deflectflow:v1:sessions')!)).toHaveLength(9))
  })

  it('Yealink scenario walks 3 cited turns then auto-escalates', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Yealink desk phone shows Register Failed/ }))
    await waitFor(() => expect(screen.getByTestId('turn-counter').textContent).toBe('1/3'))
    expect(screen.getAllByText(/Register Failed or SIP registration timeout/).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Tried that, no change' }))
    await waitFor(() => expect(screen.getByTestId('turn-counter').textContent).toBe('2/3'))
    fireEvent.click(screen.getByRole('button', { name: 'Still not working' }))
    await waitFor(() => expect(screen.getByTestId('turn-counter').textContent).toBe('3/3'))
    fireEvent.click(screen.getByRole('button', { name: 'Still not working' }))
    await waitFor(() => expect(screen.getByTestId('escalation-card')).toBeTruthy())
    expect(screen.getAllByText(/Unresolved after 3 turns/).length).toBeGreaterThan(0)
  })

  it('license scenario resolves with "That fixed it"', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /license isn't showing up/ }))
    await waitFor(() => expect(screen.getByTestId('turn-actions')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /That fixed it/ }))
    await waitFor(() => expect(screen.getAllByText(/resolved through self-serve in 1 turn/i).length).toBeGreaterThan(0))
    expect(screen.queryByTestId('escalation-card')).toBeNull()
  })

  it('renders a 60/40 two-pane workspace with live status on the right', async () => {
    render(<App />)
    const chat = screen.getByRole('region', { name: 'Diagnostic chat' })
    const status = screen.getByRole('region', { name: 'Diagnostic status' })
    expect(chat.className).toContain('lg:w-3/5')
    expect(status.className).toContain('lg:w-2/5')
    expect(screen.getByTestId('kb-tags').textContent).toContain('Desk Phone Provisioning')
    const escalate = screen.getByRole('button', { name: /Escalate to Support/ }) as HTMLButtonElement
    expect(escalate.disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /Yealink desk phone shows Register Failed/ }))
    await waitFor(() => expect(screen.getByTestId('turn-counter').textContent).toBe('1/3'))
    expect(status.contains(screen.getByTestId('turn-counter'))).toBe(true)
    expect(screen.getByTestId('steps-tried').textContent).toMatch(/Register Failed/)
    expect(escalate.disabled).toBe(false)
  })

  it('"Escalate to Support" turns the status pane into an editable Jira card', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Yealink desk phone shows Register Failed/ }))
    await waitFor(() => expect(screen.getByTestId('turn-counter').textContent).toBe('1/3'))
    fireEvent.click(screen.getByRole('button', { name: /Escalate to Support/ }))

    const status = screen.getByRole('region', { name: 'Diagnostic status' })
    await waitFor(() => expect(status.contains(screen.getByTestId('escalation-card'))).toBe(true))
    expect(screen.queryByTestId('turn-counter')).toBeNull()

    const title = screen.getByLabelText('Ticket title') as HTMLInputElement
    fireEvent.change(title, { target: { value: 'Edited: phone stuck on Register Failed' } })
    fireEvent.change(screen.getByLabelText('Urgency'), { target: { value: 'P1 · Critical' } })
    expect(screen.getByText('Edited')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /View Markdown/ }))
    const md = (screen.getByLabelText('Ticket Markdown') as HTMLTextAreaElement).value
    expect(md).toContain('Edited: phone stuck on Register Failed')
    expect(md).toContain('P1 · Critical')
    expect(screen.getByText('Copy for Jira (Markdown)')).toBeTruthy()
  })

  it('rule tester and knowledge base render', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Escalation rules/ }))
    expect(screen.getByTestId('rule-tester-result').textContent).toContain('Security concern')
    fireEvent.click(screen.getByRole('button', { name: /Knowledge base/ }))
    expect(screen.getAllByText('Desk Phone Provisioning & Network Setup').length).toBeGreaterThan(0)
  })
})
