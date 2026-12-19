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
    await waitFor(() => expect(screen.getByTestId('turn-counter').textContent).toBe('1 / 3'))
    expect(screen.getAllByText(/Register Failed or SIP registration timeout/).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Tried that, no change' }))
    await waitFor(() => expect(screen.getByTestId('turn-counter').textContent).toBe('2 / 3'))
    fireEvent.click(screen.getByRole('button', { name: 'Still not working' }))
    await waitFor(() => expect(screen.getByTestId('turn-counter').textContent).toBe('3 / 3'))
    fireEvent.click(screen.getByRole('button', { name: 'Still not working' }))
    await waitFor(() => expect(screen.getByTestId('escalation-card')).toBeTruthy())
    expect(screen.getAllByText(/Unresolved after 3 turns/).length).toBeGreaterThan(0)
  })

  it('license scenario resolves with "That fixed it"', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /license isn't showing up/ }))
    await waitFor(() => expect(screen.getByTestId('turn-actions')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /That fixed it/ }))
    await waitFor(() => expect(screen.getAllByText(/Resolved through self-serve in 1 turn/).length).toBeGreaterThan(0))
  })

  it('rule tester and knowledge base render', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Escalation rules/ }))
    expect(screen.getByTestId('rule-tester-result').textContent).toContain('Security concern')
    fireEvent.click(screen.getByRole('button', { name: /Knowledge base/ }))
    expect(screen.getAllByText('Desk Phone Provisioning & Network Setup').length).toBeGreaterThan(0)
  })
})
