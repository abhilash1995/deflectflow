/** Deflection metrics, computed from session records. Pure functions. */
import type { SessionRecord } from '../types'

export interface Metrics {
  total: number
  deflected: number
  escalated: number
  /** Deflected / (deflected + escalated), 0–100. Null when there are no sessions. */
  deflectionRate: number | null
  /** Mean diagnostic turns across deflected sessions. */
  avgTurnsToResolution: number | null
  escalationReasons: { label: string; count: number }[]
  docGaps: { query: string; category: string; count: number; lastSeen: string }[]
}

export function computeMetrics(sessions: SessionRecord[]): Metrics {
  const deflected = sessions.filter((s) => s.outcome === 'deflected')
  const escalated = sessions.filter((s) => s.outcome === 'escalated')
  const total = deflected.length + escalated.length

  const reasons = new Map<string, number>()
  for (const s of escalated) {
    const label = s.escalationLabel ?? 'Unknown'
    reasons.set(label, (reasons.get(label) ?? 0) + 1)
  }

  const gaps = new Map<string, { query: string; category: string; count: number; lastSeen: string }>()
  for (const s of sessions) {
    for (const q of s.docGaps) {
      const key = q.trim().toLowerCase()
      const existing = gaps.get(key)
      if (existing) {
        existing.count += 1
        if (s.endedAt > existing.lastSeen) existing.lastSeen = s.endedAt
      } else {
        gaps.set(key, { query: q.trim(), category: s.category, count: 1, lastSeen: s.endedAt })
      }
    }
  }

  return {
    total,
    deflected: deflected.length,
    escalated: escalated.length,
    deflectionRate: total === 0 ? null : Math.round((deflected.length / total) * 1000) / 10,
    avgTurnsToResolution:
      deflected.length === 0 ? null : Math.round((deflected.reduce((a, s) => a + s.turns, 0) / deflected.length) * 10) / 10,
    escalationReasons: Array.from(reasons, ([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
    docGaps: Array.from(gaps.values()).sort((a, b) => b.count - a.count || b.lastSeen.localeCompare(a.lastSeen)),
  }
}
