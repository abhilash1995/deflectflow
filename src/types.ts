// Shared domain types for DeflectFlow.

export type CategoryId = 'phones' | 'licensing' | 'billing' | 'other'

export interface Category {
  id: CategoryId
  label: string
  short: string
}

export interface HelpDoc {
  id: string
  title: string
  category: CategoryId
  source: 'sample' | 'custom'
  markdown: string
  updatedAt: string
}

/** A citable chunk of a help doc: one heading and the text under it. */
export interface DocSection {
  id: string // `${docId}#${anchor}`
  docId: string
  docTitle: string
  category: CategoryId
  heading: string
  anchor: string
  body: string
  steps: string[]
  questions: string[]
}

export interface Citation {
  sectionId: string
  docTitle: string
  heading: string
}

export type Urgency = 'P1 · Critical' | 'P2 · High' | 'P3 · Medium'

export type RuleId =
  | 'billing_dispute'
  | 'refund'
  | 'hardware_replacement'
  | 'security'
  | 'outage'
  | 'manual_request'
  | 'turn_limit'

export interface EscalationDecision {
  ruleId: RuleId
  ruleLabel: string
  kind: 'hard_trigger' | 'manual' | 'turn_limit'
  reason: string
  urgency: Urgency
  matchedPhrase?: string
}

export interface TicketDraft {
  title: string
  category: string
  urgency: Urgency
  trigger: string
  rootCauseHypothesis: string
  stepsAttempted: string[]
  signals: string[]
  citations: Citation[]
  transcript: { role: 'user' | 'assistant'; text: string }[]
  createdAt: string
}

export type MessageRole = 'user' | 'assistant' | 'system'

export interface ChatMessage {
  id: string
  role: MessageRole
  text: string
  /** Steps quoted from the cited section (offline mode renders these as a list). */
  steps?: string[]
  questions?: string[]
  citations?: Citation[]
  /** True when retrieval found nothing in the docs for this turn. */
  gap?: boolean
  /** Provider that produced the turn, shown as a small tag. */
  provider?: string
  notice?: string
  ticket?: TicketDraft
  ts: string
}

export type SessionStatus = 'idle' | 'active' | 'resolved' | 'escalated'

export interface ConversationState {
  sessionId: string
  category: CategoryId
  status: SessionStatus
  messages: ChatMessage[]
  diagnosticTurns: number
  usedSectionIds: string[]
  docGaps: string[]
  decision?: EscalationDecision
  /** The Tier-2 ticket after the agent's edits in the escalation card. */
  editedTicket?: TicketDraft
  startedAt: string
}

export type Outcome = 'deflected' | 'escalated'

export interface SessionRecord {
  id: string
  startedAt: string
  endedAt: string
  category: CategoryId
  firstQuery: string
  outcome: Outcome
  turns: number
  escalationRuleId?: RuleId
  escalationLabel?: string
  docGaps: string[]
  provider: string
  seeded?: boolean
}

export type ProviderKind = 'offline' | 'gemini' | 'openrouter' | 'ollama'

export interface ProviderSettings {
  provider: ProviderKind
  geminiApiKey: string
  geminiModel: string
  openrouterApiKey: string
  openrouterModel: string
  ollamaEndpoint: string
  ollamaModel: string
}
