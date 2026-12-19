/**
 * Picks which doc section grounds the next diagnostic turn.
 * Shared by every provider so offline and LLM modes cite the same sources.
 */
import type { ConversationState, DocSection } from '../types'
import { MATCH_THRESHOLD, rankSections, type ScoredSection } from './kb'

export interface Selection {
  /** The section this turn is grounded in, or null when the docs have nothing. */
  primary: ScoredSection | null
  /** Runner-up sections, passed to LLM providers as extra context. */
  supporting: ScoredSection[]
  /** True when the user's query does not match any doc (logged as a doc gap). */
  gap: boolean
  /** True when every relevant section has already been used in this session. */
  exhausted: boolean
}

export function selectSection(
  state: ConversationState,
  latestUserMessage: string,
  index: DocSection[],
): Selection {
  const userMessages = state.messages.filter((m) => m.role === 'user').map((m) => m.text)
  const isFirstTurn = state.diagnosticTurns === 0
  const opts = { category: state.category, exclude: state.usedSectionIds, diagnosticOnly: true }

  if (isFirstTurn) {
    const ranked = rankSections(latestUserMessage, index, opts)
    const best = ranked[0]
    if (!best || best.score < MATCH_THRESHOLD) {
      return { primary: null, supporting: [], gap: true, exhausted: false }
    }
    return { primary: best, supporting: ranked.slice(1, 3), gap: false, exhausted: false }
  }

  // Follow-up turn. A specific new detail ("it's directory synced") can match
  // on its own; otherwise rank on the whole conversation, latest message twice.
  // It must stay in the chosen category and match on 2+ terms, so a stray
  // word like "failing" can't jump from a phone issue to a billing doc.
  const own = rankSections(latestUserMessage, index, opts).filter(
    (r) => r.matchedTerms.length >= 2 && (state.category === 'other' || r.section.category === state.category),
  )
  if (own[0] && own[0].score >= MATCH_THRESHOLD * 1.5) {
    return { primary: own[0], supporting: own.slice(1, 3), gap: false, exhausted: false }
  }

  // Stay in the doc the conversation is already about, and walk its remaining
  // relevant sections in the doc's own order: the doc author owns the
  // troubleshooting sequence, not the scorer.
  const lastUsed = state.usedSectionIds[state.usedSectionIds.length - 1]
  const lastDocId = lastUsed?.split('#')[0]
  const context = [latestUserMessage, latestUserMessage, ...userMessages].join(' ')
  const ranked = rankSections(context, index, opts).filter((r) => r.score >= MATCH_THRESHOLD / 2)
  const sameDoc = ranked
    .filter((r) => r.section.docId === lastDocId)
    .sort((a, b) => index.indexOf(a.section) - index.indexOf(b.section))
  const pool = sameDoc.length > 0 ? sameDoc : ranked
  const best = pool[0]
  if (!best) {
    return { primary: null, supporting: [], gap: false, exhausted: true }
  }
  return { primary: best, supporting: pool.slice(1, 3), gap: false, exhausted: false }
}
