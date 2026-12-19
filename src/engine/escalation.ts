/**
 * Deterministic escalation rules.
 *
 * These rules are product policy, not model output. They are a plain config
 * object so a PM, support lead or auditor can read exactly when a human takes
 * over, and so the UI can render the same object the engine runs.
 *
 * Evaluation order (first match wins):
 *   1. manual_request: the user clicked "Still stuck — talk to support"
 *   2. hard triggers:  phrase match on the user's latest message
 *   3. turn_limit:     the user replies again after N diagnostic turns without
 *                      marking the issue resolved
 */
import type { EscalationDecision, RuleId, Urgency } from '../types'

export interface HardTriggerRule {
  id: Exclude<RuleId, 'manual_request' | 'turn_limit'>
  label: string
  /** Whole-word, case-insensitive phrases. The first entry is the canonical trigger from the PRD. */
  phrases: string[]
  urgency: Urgency
  rationale: string
  hypothesis: string
}

export const ESCALATION_RULES = {
  version: '1.0.0',
  maxDiagnosticTurns: 3,
  hardTriggers: [
    {
      id: 'security',
      label: 'Security concern',
      phrases: ['security'],
      urgency: 'P1 · Critical',
      rationale: 'Possible security exposure must reach a human immediately, never a bot loop.',
      hypothesis: 'User reports a potential security issue. Treat as a possible incident until Tier-2 confirms scope.',
    },
    {
      id: 'outage',
      label: 'Service outage',
      phrases: ['outage', 'outages'],
      urgency: 'P1 · Critical',
      rationale: 'An outage affects many users; self-serve steps cannot fix a platform-side failure.',
      hypothesis: 'User reports a service outage. Check the status page and incident channel before per-user troubleshooting.',
    },
    {
      id: 'billing_dispute',
      label: 'Billing dispute',
      phrases: ['billing dispute', 'billing disputes'],
      urgency: 'P2 · High',
      rationale: 'Disputes need account authority and an audit trail that self-serve cannot provide.',
      hypothesis: 'Customer disputes a charge. Needs a billing specialist to review invoice history and contract terms.',
    },
    {
      id: 'refund',
      label: 'Refund request',
      phrases: ['refund', 'refunds', 'refunded', 'refunding'],
      urgency: 'P2 · High',
      rationale: 'Refunds move money and are policy-gated; a bot should never promise or deny one.',
      hypothesis: 'Customer requests a refund. Policy-gated decision, not a troubleshooting failure.',
    },
    {
      id: 'hardware_replacement',
      label: 'Hardware replacement',
      phrases: ['hardware replacement', 'replacement hardware', 'replace the hardware'],
      urgency: 'P3 · Medium',
      rationale: 'RMAs need serial numbers, shipping and warranty checks handled by a person.',
      hypothesis: 'Device may be faulty. Needs RMA eligibility check (serial number, warranty, shipping address).',
    },
  ] satisfies HardTriggerRule[] as HardTriggerRule[],
  manual: {
    id: 'manual_request' as const,
    label: 'Asked for a human',
    urgency: 'P3 · Medium' as Urgency,
    rationale: 'Users who ask for a person get one, at any point, with no friction.',
  },
  turnLimit: {
    id: 'turn_limit' as const,
    label: 'Unresolved after 3 turns',
    urgency: 'P3 · Medium' as Urgency,
    rationale: 'Past three diagnostic turns, more bot questions cost more goodwill than they save in tickets.',
  },
} as const

export type EscalationRules = typeof ESCALATION_RULES

export interface EscalationInput {
  /** The user's latest message (hard triggers are checked on every user message). */
  latestUserMessage: string
  /** Assistant diagnostic turns already completed in this session. */
  diagnosticTurns: number
  /** True when the user pressed "Still stuck — talk to support". */
  manualRequest?: boolean
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Whole-word, case-insensitive phrase match. Whitespace inside a phrase matches any whitespace run. */
export function matchPhrase(text: string, phrase: string): boolean {
  const pattern = phrase.trim().split(/\s+/).map(escapeRegExp).join('\\s+')
  return new RegExp(`(^|[^a-z0-9])${pattern}($|[^a-z0-9])`, 'i').test(text)
}

export function findHardTrigger(
  text: string,
  rules: EscalationRules = ESCALATION_RULES,
): { rule: HardTriggerRule; phrase: string } | null {
  for (const rule of rules.hardTriggers) {
    for (const phrase of rule.phrases) {
      if (matchPhrase(text, phrase)) return { rule, phrase }
    }
  }
  return null
}

/**
 * Pure decision function. Returns null when the conversation should continue,
 * otherwise the rule that fired. No I/O, no model calls, fully unit-testable.
 */
export function evaluateEscalation(
  input: EscalationInput,
  rules: EscalationRules = ESCALATION_RULES,
): EscalationDecision | null {
  if (input.manualRequest) {
    return {
      ruleId: rules.manual.id,
      ruleLabel: rules.manual.label,
      kind: 'manual',
      reason: 'User clicked "Still stuck — talk to support".',
      urgency: rules.manual.urgency,
    }
  }

  const hit = findHardTrigger(input.latestUserMessage, rules)
  if (hit) {
    return {
      ruleId: hit.rule.id,
      ruleLabel: hit.rule.label,
      kind: 'hard_trigger',
      reason: `Hard trigger "${hit.rule.phrases[0]}" matched "${hit.phrase}" in the user's message.`,
      urgency: hit.rule.urgency,
      matchedPhrase: hit.phrase,
    }
  }

  if (input.diagnosticTurns >= rules.maxDiagnosticTurns) {
    return {
      ruleId: rules.turnLimit.id,
      ruleLabel: rules.turnLimit.label,
      kind: 'turn_limit',
      reason: `Issue still unresolved after ${input.diagnosticTurns} diagnostic turns (limit ${rules.maxDiagnosticTurns}).`,
      urgency: rules.turnLimit.urgency,
    }
  }

  return null
}

const NEGATION = /\b(not|no luck|still|nope|doesn'?t|didn'?t|isn'?t|won'?t|can'?t|cannot|never)\b/i
const RESOLVED = /\b(fixed|resolved|solved|works now|working now|that worked|it worked|all good|sorted|registered now|showing now|went through)\b/i

/**
 * Deterministic "is the user telling us it's fixed?" check. Any negation wins,
 * so "still not fixed" stays unresolved. The explicit "That fixed it" button is
 * the primary path; this only catches users who type it instead.
 */
export function isResolutionMessage(text: string): boolean {
  if (NEGATION.test(text)) return false
  return RESOLVED.test(text)
}
