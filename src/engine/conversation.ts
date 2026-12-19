/**
 * The conversation loop. Pure state-in, state-out functions (plus an async
 * provider call), so the whole flow can be exercised in unit tests.
 *
 * Order on every user message:
 *   1. If the user says it's fixed after at least one turn  -> resolved (deflected)
 *   2. evaluateEscalation()                                  -> escalated (stop the loop)
 *   3. Otherwise retrieve a section and ask the provider     -> one diagnostic turn
 */
import type {
  CategoryId,
  ChatMessage,
  ConversationState,
  DocSection,
  EscalationDecision,
  SessionRecord,
} from '../types'
import { evaluateEscalation, isResolutionMessage } from './escalation'
import type { DiagnosticProvider } from './providers'
import { selectSection } from './retrieval'
import { buildTicket } from './ticket'

let counter = 0
export function uid(prefix = 'id'): string {
  counter += 1
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

const now = () => new Date().toISOString()

export function newConversation(category: CategoryId): ConversationState {
  return {
    sessionId: uid('sess'),
    category,
    status: 'idle',
    messages: [],
    diagnosticTurns: 0,
    usedSectionIds: [],
    docGaps: [],
    startedAt: now(),
  }
}

function msg(partial: Omit<ChatMessage, 'id' | 'ts'>): ChatMessage {
  return { id: uid('msg'), ts: now(), ...partial }
}

export interface StepResult {
  state: ConversationState
  /** Present when the session ended (resolved or escalated) and should be logged. */
  record?: SessionRecord
}

export function toRecord(state: ConversationState, provider: string): SessionRecord {
  const firstQuery = state.messages.find((m) => m.role === 'user')?.text ?? ''
  return {
    id: state.sessionId,
    startedAt: state.startedAt,
    endedAt: now(),
    category: state.category,
    firstQuery,
    outcome: state.status === 'escalated' ? 'escalated' : 'deflected',
    turns: state.diagnosticTurns,
    escalationRuleId: state.decision?.ruleId,
    escalationLabel: state.decision?.ruleLabel,
    docGaps: state.docGaps,
    provider,
  }
}

function escalate(state: ConversationState, decision: EscalationDecision, provider: string): StepResult {
  const ticket = buildTicket(state, decision)
  const next: ConversationState = {
    ...state,
    status: 'escalated',
    decision,
    messages: [
      ...state.messages,
      msg({
        role: 'system',
        text:
          decision.kind === 'hard_trigger'
            ? `This needs a person. Your message matched the "${decision.ruleLabel}" rule, so I've stopped troubleshooting and prepared a Tier-2 ticket with everything so far.`
            : decision.kind === 'manual'
              ? "Handing you to a person. I've prepared a Tier-2 ticket with everything we've tried so you don't have to repeat yourself."
              : `We've tried ${state.diagnosticTurns} rounds of fixes from the docs without resolving this, so I'm handing it to a person with a Tier-2 ticket.`,
        ticket,
      }),
    ],
  }
  return { state: next, record: toRecord(next, provider) }
}

export function markResolved(state: ConversationState, provider: string): StepResult {
  if (state.status !== 'active') return { state }
  const next: ConversationState = {
    ...state,
    status: 'resolved',
    messages: [
      ...state.messages,
      msg({ role: 'system', text: `Resolved through self-serve in ${state.diagnosticTurns} turn${state.diagnosticTurns === 1 ? '' : 's'}. No ticket needed.` }),
    ],
  }
  return { state: next, record: toRecord(next, provider) }
}

export function requestHuman(state: ConversationState, provider: string): StepResult {
  if (state.status !== 'active') return { state }
  const decision = evaluateEscalation({ latestUserMessage: '', diagnosticTurns: state.diagnosticTurns, manualRequest: true })
  return escalate(state, decision!, provider)
}

export async function processUserMessage(
  input: ConversationState,
  text: string,
  deps: { index: DocSection[]; provider: DiagnosticProvider },
): Promise<StepResult> {
  const trimmed = text.trim()
  if (!trimmed || input.status === 'resolved' || input.status === 'escalated') return { state: input }

  let state: ConversationState = {
    ...input,
    status: 'active',
    startedAt: input.status === 'idle' ? now() : input.startedAt,
    messages: [...input.messages, msg({ role: 'user', text: trimmed })],
  }

  // 1. User says it's fixed.
  if (state.diagnosticTurns > 0 && isResolutionMessage(trimmed)) {
    return markResolved(state, deps.provider.label)
  }

  // 2. Deterministic escalation rules run before any model call.
  const decision = evaluateEscalation({ latestUserMessage: trimmed, diagnosticTurns: state.diagnosticTurns })
  if (decision) return escalate(state, decision, deps.provider.label)

  // 3. One grounded diagnostic turn.
  const selection = selectSection(state, trimmed, deps.index)
  const reply = await deps.provider.respond({ state, latestUserMessage: trimmed, selection })

  state = {
    ...state,
    diagnosticTurns: state.diagnosticTurns + 1,
    usedSectionIds: selection.primary ? [...state.usedSectionIds, selection.primary.section.id] : state.usedSectionIds,
    docGaps: selection.gap ? [...state.docGaps, trimmed] : state.docGaps,
    messages: [
      ...state.messages,
      msg({
        role: 'assistant',
        text: reply.text,
        steps: reply.steps,
        questions: reply.questions,
        citations: reply.citations,
        gap: reply.gap,
        provider: reply.provider,
        notice: reply.notice,
      }),
    ],
  }
  return { state }
}
