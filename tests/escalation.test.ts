import { describe, expect, it } from 'vitest'
import { ESCALATION_RULES, evaluateEscalation, isResolutionMessage, matchPhrase } from '../src/engine/escalation'

describe('hard triggers', () => {
  it.each([
    ['I need a refund for duplicate seats', 'refund'],
    ['We have a billing dispute on invoice 1042', 'billing_dispute'],
    ['Phone is cracked, need a hardware replacement', 'hardware_replacement'],
    ['Possible security issue: someone added admins', 'security'],
    ['Is there an outage? Nothing connects', 'outage'],
    ['REFUND please', 'refund'],
  ])('"%s" fires %s', (text, ruleId) => {
    const d = evaluateEscalation({ latestUserMessage: text, diagnosticTurns: 0 })
    expect(d?.ruleId).toBe(ruleId)
    expect(d?.kind).toBe('hard_trigger')
  })

  it('matches whole words only', () => {
    expect(matchPhrase('non-refundable deposit', 'refund')).toBe(false)
    expect(matchPhrase('refund.', 'refund')).toBe(true)
    expect(matchPhrase('billing   dispute', 'billing dispute')).toBe(true)
  })

  it('does not fire on ordinary troubleshooting text', () => {
    expect(evaluateEscalation({ latestUserMessage: 'My Yealink phone shows Register Failed', diagnosticTurns: 0 })).toBeNull()
  })

  it('outranks the turn limit and uses the rule urgency', () => {
    const d = evaluateEscalation({ latestUserMessage: 'we have an outage', diagnosticTurns: 5 })
    expect(d?.ruleId).toBe('outage')
    expect(d?.urgency).toBe('P1 · Critical')
  })
})

describe('turn limit', () => {
  it('keeps diagnosing for turns 0-2', () => {
    for (let t = 0; t < ESCALATION_RULES.maxDiagnosticTurns; t++) {
      expect(evaluateEscalation({ latestUserMessage: 'still failing', diagnosticTurns: t })).toBeNull()
    }
  })
  it('escalates when the user replies after 3 unresolved turns', () => {
    const d = evaluateEscalation({ latestUserMessage: 'still failing', diagnosticTurns: 3 })
    expect(d?.ruleId).toBe('turn_limit')
  })
})

describe('manual request', () => {
  it('always wins', () => {
    const d = evaluateEscalation({ latestUserMessage: '', diagnosticTurns: 0, manualRequest: true })
    expect(d?.ruleId).toBe('manual_request')
  })
})

describe('resolution detection', () => {
  it.each([
    ['That fixed it, thanks', true],
    ['works now!', true],
    ['still not fixed', false],
    ["didn't work", false],
    ['no luck, same error', false],
  ])('"%s" -> %s', (text, expected) => {
    expect(isResolutionMessage(text)).toBe(expected)
  })
})
