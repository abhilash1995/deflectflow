import { RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge, Button, Card, CardHeader, SectionLabel } from '../components/ui'
import { categoryLabel } from '../data/seedDocs'
import { computeMetrics } from '../engine/analytics'
import type { SessionRecord } from '../types'

interface Props {
  sessions: SessionRecord[]
  onReset: () => void
}

export function AnalyticsView({ sessions, onReset }: Props) {
  const m = useMemo(() => computeMetrics(sessions), [sessions])
  const [confirming, setConfirming] = useState(false)
  const live = sessions.filter((s) => !s.seeded).length
  const maxReason = Math.max(1, ...m.escalationReasons.map((r) => r.count))
  const recent = [...sessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt)).slice(0, 8)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-6">
        <div>
          <h1 className="text-sm font-semibold text-zinc-900">Deflection analytics</h1>
          <p className="text-xs text-zinc-500">
            {m.total} sessions · {sessions.length - live} seeded, {live} live from this browser
          </p>
        </div>
        {confirming ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-600">Reset docs and sessions to the demo seed?</span>
            <Button size="sm" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                onReset()
                setConfirming(false)
              }}
            >
              Reset
            </Button>
          </div>
        ) : (
          <Button size="sm" onClick={() => setConfirming(true)}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset Demo Data
          </Button>
        )}
      </header>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Stat
              label="Self-Serve Deflection Rate"
              value={m.deflectionRate === null ? '—' : `${m.deflectionRate}%`}
              detail={`${m.deflected} resolved without a ticket · ${m.escalated} escalated`}
              testId="metric-deflection"
            />
            <Stat
              label="Avg. Turns to Resolution"
              value={m.avgTurnsToResolution === null ? '—' : m.avgTurnsToResolution.toFixed(1)}
              detail="Mean diagnostic turns across deflected sessions"
              testId="metric-turns"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Top escalation reasons" subtitle="Which rule handed the session to a person" />
              <div className="space-y-3 p-4" role="list" aria-label="Escalation reasons">
                {m.escalationReasons.length === 0 && <p className="text-xs text-zinc-400">No escalations yet.</p>}
                {m.escalationReasons.map((r) => (
                  <div key={r.label} role="listitem" title={`${r.label}: ${r.count} session${r.count === 1 ? '' : 's'}`} className="group">
                    <div className="mb-1 flex items-baseline justify-between text-xs">
                      <span className="text-zinc-700">{r.label}</span>
                      <span className="font-mono tabular-nums text-zinc-900">{r.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-100">
                      <div
                        className="h-2 rounded-full bg-indigo-500 transition-[width] group-hover:bg-indigo-600"
                        style={{ width: `${(r.count / maxReason) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Missing help-doc gaps"
                subtitle="Questions that matched no doc section. Each row is a doc to write."
                right={<Badge tone={m.docGaps.length ? 'amber' : 'green'}>{m.docGaps.length} open</Badge>}
              />
              <table className="w-full text-left text-sm" data-testid="gap-table">
                <thead className="border-b border-zinc-100 text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-2 font-medium">Query</th>
                    <th className="px-4 py-2 font-medium">Category</th>
                    <th className="px-4 py-2 text-right font-medium">Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {m.docGaps.map((g) => (
                    <tr key={g.query}>
                      <td className="px-4 py-2 text-zinc-800">{g.query}</td>
                      <td className="px-4 py-2 text-xs text-zinc-500">{categoryLabel(g.category)}</td>
                      <td className="px-4 py-2 text-right font-mono text-xs tabular-nums text-zinc-700">{g.count}×</td>
                    </tr>
                  ))}
                  {m.docGaps.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-4 py-3 text-xs text-zinc-400">
                        No gaps logged.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Card>
          </div>

          <Card>
            <CardHeader title="Recent sessions" subtitle="Every live session is logged automatically when it resolves or escalates" />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-100 text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-2 font-medium">Issue</th>
                    <th className="px-4 py-2 font-medium">Category</th>
                    <th className="px-4 py-2 font-medium">Outcome</th>
                    <th className="px-4 py-2 text-right font-medium">Turns</th>
                    <th className="px-4 py-2 font-medium">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {recent.map((s) => (
                    <tr key={s.id}>
                      <td className="max-w-xs truncate px-4 py-2 text-zinc-800" title={s.firstQuery}>
                        {s.firstQuery}
                      </td>
                      <td className="px-4 py-2 text-xs text-zinc-500">{categoryLabel(s.category)}</td>
                      <td className="px-4 py-2">
                        {s.outcome === 'deflected' ? (
                          <Badge tone="green">Deflected</Badge>
                        ) : (
                          <Badge tone="red">Escalated · {s.escalationLabel}</Badge>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-xs tabular-nums">{s.turns}</td>
                      <td className="px-4 py-2 text-xs text-zinc-500">{s.seeded ? 'Seed' : 'Live'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <p className="text-xs text-zinc-400">
            Deflection rate counts only sessions that ended (resolved or escalated). Sessions abandoned mid-chat are not logged, which flatters the rate; see the PRD's open questions.
          </p>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, detail, testId }: { label: string; value: string; detail: string; testId: string }) {
  return (
    <Card className="p-5">
      <SectionLabel>{label}</SectionLabel>
      <div className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-zinc-900" data-testid={testId}>
        {value}
      </div>
      <div className="mt-1 text-xs text-zinc-500">{detail}</div>
    </Card>
  )
}
