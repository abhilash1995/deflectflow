import { describe, expect, it } from 'vitest'
import { SAMPLE_DOCS } from '../src/data/seedDocs'
import { SCENARIOS } from '../src/data/scenarios'
import { newConversation, processUserMessage, requestHuman } from '../src/engine/conversation'
import { buildIndex, parseSections } from '../src/engine/kb'
import { offlineProvider } from '../src/engine/providers'
import { ticketToMarkdown } from '../src/engine/ticket'

const index = buildIndex(SAMPLE_DOCS)
const deps = { index, provider: offlineProvider }

describe('knowledge base parsing', () => {
  it('splits each sample doc into citable sections with steps', () => {
    for (const doc of SAMPLE_DOCS) {
      const sections = parseSections(doc)
      expect(sections.length).toBeGreaterThanOrEqual(4)
      expect(sections.some((s) => s.steps.length >= 3)).toBe(true)
    }
  })
})

describe('sample scenarios in Offline Demo Mode', () => {
  it('Yealink Register Failed: diagnoses 3 turns, then escalates on the 4th reply', async () => {
    const s = SCENARIOS.find((x) => x.id === 'yealink')!
    let state = newConversation(s.category)
    state = (await processUserMessage(state, s.prompt, deps)).state
    const first = state.messages.at(-1)!
    expect(first.citations?.[0].heading).toMatch(/Register Failed/)
    expect(first.questions?.length).toBeGreaterThanOrEqual(1)
    expect(first.questions!.length).toBeLessThanOrEqual(2)

    state = (await processUserMessage(state, 'Tried that, no change', deps)).state
    state = (await processUserMessage(state, 'Still not working', deps)).state
    expect(state.diagnosticTurns).toBe(3)
    expect(new Set(state.usedSectionIds).size).toBe(3)
    expect(state.usedSectionIds.every((id) => id.startsWith('doc-phones#'))).toBe(true)

    const end = await processUserMessage(state, 'Nope, still Register Failed', deps)
    expect(end.state.status).toBe('escalated')
    expect(end.state.decision?.ruleId).toBe('turn_limit')
    expect(end.record?.outcome).toBe('escalated')
    const ticket = end.state.messages.at(-1)!.ticket!
    expect(ticket.stepsAttempted.length).toBeGreaterThanOrEqual(3)
    const md = ticketToMarkdown(ticket)
    expect(md).toContain('### Root-cause hypothesis')
    expect(md).toContain('### Steps already attempted')
  })

  it('Refund for duplicate seats: escalates immediately on the refund trigger', async () => {
    const s = SCENARIOS.find((x) => x.id === 'refund')!
    const end = await processUserMessage(newConversation(s.category), s.prompt, deps)
    expect(end.state.status).toBe('escalated')
    expect(end.state.decision?.ruleId).toBe('refund')
    expect(end.state.diagnosticTurns).toBe(0)
    expect(end.state.messages.at(-1)!.ticket?.urgency).toBe('P2 · High')
  })

  it('New license not showing: cites the sync-delay section and resolves on "That fixed it"', async () => {
    const s = SCENARIOS.find((x) => x.id === 'license')!
    let state = newConversation(s.category)
    state = (await processUserMessage(state, s.prompt, deps)).state
    expect(state.messages.at(-1)!.citations?.[0].heading).toMatch(/sync delays/i)
    const end = await processUserMessage(state, 'That fixed it, thanks', deps)
    expect(end.state.status).toBe('resolved')
    expect(end.record?.outcome).toBe('deflected')
    expect(end.record?.turns).toBe(1)
  })

  it('logs unmatched questions as doc gaps', async () => {
    const r = await processUserMessage(newConversation('other'), 'How do I configure SAML SSO for contractors?', deps)
    expect(r.state.messages.at(-1)!.gap).toBe(true)
    expect(r.state.docGaps).toHaveLength(1)
  })

  it('"Still stuck — talk to support" escalates at any point', async () => {
    let state = newConversation('billing')
    state = (await processUserMessage(state, 'Auto-pay failed on our last invoice', deps)).state
    const end = requestHuman(state, offlineProvider.label)
    expect(end.state.decision?.ruleId).toBe('manual_request')
  })
})
