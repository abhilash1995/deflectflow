import { FlaskConical } from 'lucide-react'
import { useState } from 'react'
import { Badge, Card, CardHeader, urgencyTone } from '../components/ui'
import { ESCALATION_RULES, evaluateEscalation } from '../engine/escalation'

/** The escalation policy, rendered straight from the config the engine runs. */
export function RulesView() {
  const [text, setText] = useState('We think there is a security problem with admin roles')
  const [turns, setTurns] = useState(0)
  const decision = evaluateEscalation({ latestUserMessage: text, diagnosticTurns: turns })
  const R = ESCALATION_RULES

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center border-b border-zinc-200 bg-white px-6">
        <div>
          <h1 className="text-sm font-semibold text-zinc-900">Escalation rules</h1>
          <p className="text-xs text-zinc-500">
            Deterministic policy v{R.version}. These run before any model is called; a model can phrase answers but never decides a handoff.
          </p>
        </div>
      </header>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-5xl space-y-4">
          <Card>
            <CardHeader title="Rules, in evaluation order" subtitle="First match wins. Source: src/engine/escalation.ts" />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-100 text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-2 font-medium">#</th>
                    <th className="px-4 py-2 font-medium">Rule</th>
                    <th className="px-4 py-2 font-medium">Fires when</th>
                    <th className="px-4 py-2 font-medium">Urgency</th>
                    <th className="px-4 py-2 font-medium">Why</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  <tr>
                    <td className="px-4 py-2.5 text-zinc-400">1</td>
                    <td className="px-4 py-2.5 font-medium text-zinc-900">{R.manual.label}</td>
                    <td className="px-4 py-2.5 text-zinc-600">User clicks "Still stuck — talk to support"</td>
                    <td className="px-4 py-2.5"><Badge tone={urgencyTone(R.manual.urgency)}>{R.manual.urgency}</Badge></td>
                    <td className="px-4 py-2.5 text-xs text-zinc-500">{R.manual.rationale}</td>
                  </tr>
                  {R.hardTriggers.map((r, i) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 text-zinc-400">{i + 2}</td>
                      <td className="px-4 py-2.5 font-medium text-zinc-900">{r.label}</td>
                      <td className="px-4 py-2.5 text-zinc-600">
                        Message contains{' '}
                        {r.phrases.map((p, j) => (
                          <span key={p}>
                            {j > 0 && ', '}
                            <code className="rounded bg-zinc-100 px-1 font-mono text-xs">{p}</code>
                          </span>
                        ))}
                      </td>
                      <td className="px-4 py-2.5"><Badge tone={urgencyTone(r.urgency)}>{r.urgency}</Badge></td>
                      <td className="px-4 py-2.5 text-xs text-zinc-500">{r.rationale}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="px-4 py-2.5 text-zinc-400">{R.hardTriggers.length + 2}</td>
                    <td className="px-4 py-2.5 font-medium text-zinc-900">{R.turnLimit.label}</td>
                    <td className="px-4 py-2.5 text-zinc-600">User replies again after {R.maxDiagnosticTurns} diagnostic turns without marking it fixed</td>
                    <td className="px-4 py-2.5"><Badge tone={urgencyTone(R.turnLimit.urgency)}>{R.turnLimit.urgency}</Badge></td>
                    <td className="px-4 py-2.5 text-xs text-zinc-500">{R.turnLimit.rationale}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="border-t border-zinc-100 px-4 py-3 text-xs text-zinc-500">
              Matching is whole-word and case-insensitive, so "non-refundable" does not fire the refund rule. A user saying "that fixed it" (with no negation) ends the session as deflected.
            </div>
          </Card>

          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <FlaskConical className="h-4 w-4 text-zinc-400" aria-hidden /> Rule tester
                </span>
              }
              subtitle="Type any message to see which rule fires. Same function the chat uses."
            />
            <div className="grid gap-4 p-4 md:grid-cols-[1fr_auto]">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                aria-label="Test message"
                className="h-9 w-full rounded-md border border-zinc-200 px-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
              <label className="flex items-center gap-2 text-xs text-zinc-600">
                Turns completed
                <select
                  value={turns}
                  onChange={(e) => setTurns(Number(e.target.value))}
                  className="h-9 rounded-md border border-zinc-200 bg-white px-2 text-sm"
                >
                  {[0, 1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <div className="md:col-span-2" data-testid="rule-tester-result">
                {decision ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
                    <span className="font-medium">Escalate:</span> {decision.ruleLabel}
                    <Badge tone={urgencyTone(decision.urgency)}>{decision.urgency}</Badge>
                    <span className="text-xs text-red-800/80">{decision.reason}</span>
                  </div>
                ) : (
                  <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                    No rule fires. The assistant keeps diagnosing.
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
