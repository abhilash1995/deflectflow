/**
 * Builds the Tier-2 escalation ticket from the session, deterministically.
 * Nothing here calls a model: the ticket is assembled from the transcript,
 * the cited sections and the rule that fired.
 */
import { categoryLabel } from '../data/seedDocs'
import type { Citation, ConversationState, EscalationDecision, TicketDraft } from '../types'
import { ESCALATION_RULES } from './escalation'

const ACTION_VERBS = /\b(tried|rebooted|restarted|reset|resynced|reassigned|checked|confirmed|updated|retried|cleared|unplugged|replugged|synced|signed out|logged out)\b/i

function truncate(s: string, n: number): string {
  const clean = s.replace(/\s+/g, ' ').trim()
  return clean.length > n ? `${clean.slice(0, n - 1).trimEnd()}…` : clean
}

/** Pulls error codes, quoted errors and known technical terms out of user text. */
export function extractSignals(userTexts: string[]): string[] {
  const text = userTexts.join(' \n ')
  const out = new Set<string>()
  for (const m of text.matchAll(/\b(4\d\d|5\d\d)\b/g)) out.add(`HTTP/SIP ${m[1]}`)
  for (const m of text.matchAll(/["“']([^"”']{4,60})["”']/g)) out.add(`Quoted error: "${m[1]}"`)
  const terms: [RegExp, string][] = [
    [/register(ed|ation)? fail/i, 'Registration failure reported'],
    [/\bvlan\b/i, 'VLAN mentioned'],
    [/\btime ?out\b/i, 'Timeout mentioned'],
    [/\b(entra|azure ad|okta|google workspace|directory)\b/i, 'Directory-synced users'],
    [/\b(every|all) (phones?|users?)\b/i, 'Multiple users or devices affected'],
    [/\bduplicate/i, 'Duplicate records mentioned'],
    [/\b(expired|declined)\b/i, 'Payment declined or expired'],
  ]
  for (const [re, label] of terms) if (re.test(text)) out.add(label)
  return Array.from(out).slice(0, 6)
}

export function buildTicket(state: ConversationState, decision: EscalationDecision): TicketDraft {
  const userMsgs = state.messages.filter((m) => m.role === 'user')
  const firstQuery = userMsgs[0]?.text ?? '(no description)'
  const category = categoryLabel(state.category)

  // Steps the assistant proposed that the user then came back on (i.e. did not fix it).
  const stepsAttempted: string[] = []
  const citations: Citation[] = []
  state.messages.forEach((m, i) => {
    if (m.role !== 'assistant' || !m.citations?.length) return
    const repliedAfter = state.messages.slice(i + 1).some((n) => n.role === 'user')
    for (const c of m.citations) if (!citations.some((x) => x.sectionId === c.sectionId)) citations.push(c)
    if (!repliedAfter) return
    const cite = m.citations[0]
    stepsAttempted.push(`Walked through "${cite.heading}" (${cite.docTitle}); user reported it did not resolve the issue.`)
  })
  for (const u of userMsgs) {
    if (ACTION_VERBS.test(u.text)) stepsAttempted.push(`User reported: "${truncate(u.text, 140)}"`)
  }
  if (stepsAttempted.length === 0) stepsAttempted.push('None. Escalated before any troubleshooting step was attempted.')

  const signals = extractSignals(userMsgs.map((u) => u.text))

  let rootCauseHypothesis: string
  const trigger = ESCALATION_RULES.hardTriggers.find((r) => r.id === decision.ruleId)
  if (trigger) {
    rootCauseHypothesis = trigger.hypothesis
  } else if (citations.length > 0) {
    const last = citations[citations.length - 1]
    rootCauseHypothesis = `Most likely outside the self-serve fixes in "${last.heading}" (${last.docTitle}). The documented steps did not resolve it, so suspect account-side configuration or a platform issue that needs Tier-2 access.`
  } else if (state.docGaps.length > 0) {
    rootCauseHypothesis = 'Not covered by the current help docs (doc gap). Needs Tier-2 triage and a follow-up doc.'
  } else {
    rootCauseHypothesis = 'Not enough diagnostic detail yet. Start Tier-2 triage from the transcript below.'
  }

  const transcript = state.messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      text: truncate([m.text, ...(m.steps ?? []).slice(0, 3), ...(m.questions ?? [])].join(' '), 220),
    }))

  return {
    title: `[${category}] ${truncate(firstQuery, 72)}`,
    category,
    urgency: decision.urgency,
    trigger: `${decision.ruleLabel}: ${decision.reason}`,
    rootCauseHypothesis,
    stepsAttempted,
    signals,
    citations,
    transcript,
    createdAt: new Date().toISOString(),
  }
}

/** Markdown for pasting into Jira (Jira Cloud's editor converts Markdown on paste). */
export function ticketToMarkdown(t: TicketDraft): string {
  const lines = [
    `## ${t.title}`,
    '',
    `**Category:** ${t.category}  `,
    `**Urgency:** ${t.urgency}  `,
    `**Escalation trigger:** ${t.trigger}  `,
    `**Created:** ${new Date(t.createdAt).toUTCString()}`,
    '',
    '### Root-cause hypothesis',
    t.rootCauseHypothesis,
    '',
    '### Steps already attempted',
    ...t.stepsAttempted.filter((s) => s.trim()).map((s, i) => `${i + 1}. ${s.trim()}`),
  ]
  if (t.signals.length) lines.push('', '### Signals from the user', ...t.signals.map((s) => `- ${s}`))
  if (t.citations.length) lines.push('', '### Help-doc sections used', ...t.citations.map((c) => `- ${c.docTitle} › ${c.heading}`))
  lines.push(
    '',
    '### Transcript',
    ...t.transcript.map((m) => `> **${m.role === 'user' ? 'User' : 'DeflectFlow'}:** ${m.text}`),
    '',
    '_Generated by DeflectFlow self-serve triage._',
  )
  return lines.join('\n')
}
