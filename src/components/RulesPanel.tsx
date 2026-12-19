import { ShieldAlert } from 'lucide-react'
import { ESCALATION_RULES } from '../engine/escalation'
import type { ConversationState } from '../types'
import { Badge, SectionLabel, cn, urgencyTone } from './ui'

/** Live view of the escalation rules for the current session. */
export function RulesPanel({ state }: { state: ConversationState }) {
  const max = ESCALATION_RULES.maxDiagnosticTurns
  const fired = state.decision?.ruleId
  const pct = Math.min(100, (state.diagnosticTurns / max) * 100)

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between">
          <SectionLabel>Diagnostic turns</SectionLabel>
          <span className="font-mono text-xs text-zinc-600" data-testid="turn-counter">
            {state.diagnosticTurns} / {max}
          </span>
        </div>
        <div
          className="mt-2 flex gap-1"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuenow={state.diagnosticTurns}
          aria-label="Diagnostic turns used"
        >
          {Array.from({ length: max }, (_, i) => (
            <div
              key={i}
              className={cn('h-1.5 flex-1 rounded-full', i < state.diagnosticTurns ? (pct >= 100 ? 'bg-amber-500' : 'bg-indigo-500') : 'bg-zinc-200')}
            />
          ))}
        </div>
        <p className="mt-1.5 text-xs text-zinc-500">
          {state.diagnosticTurns >= max && state.status === 'active'
            ? 'Limit reached. The next unresolved reply escalates.'
            : `Escalates if the user replies again after ${max} unresolved turns.`}
        </p>
      </div>

      <div>
        <SectionLabel>Hard triggers · checked on every message</SectionLabel>
        <ul className="mt-2 space-y-1.5">
          {ESCALATION_RULES.hardTriggers.map((r) => (
            <li
              key={r.id}
              className={cn(
                'flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-xs',
                fired === r.id ? 'border-red-300 bg-red-50' : 'border-zinc-200 bg-white',
              )}
            >
              <span className="flex items-center gap-1.5">
                {fired === r.id && <ShieldAlert className="h-3.5 w-3.5 text-red-600" aria-hidden />}
                <code className="font-mono text-zinc-700">"{r.phrases[0]}"</code>
              </span>
              <Badge tone={urgencyTone(r.urgency)}>{r.urgency.split(' ')[0]}</Badge>
            </li>
          ))}
          <li
            className={cn(
              'flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-xs',
              fired === 'manual_request' ? 'border-red-300 bg-red-50' : 'border-zinc-200 bg-white',
            )}
          >
            <span className="text-zinc-700">"Still stuck — talk to support" click</span>
            <Badge>P3</Badge>
          </li>
          <li
            className={cn(
              'flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-xs',
              fired === 'turn_limit' ? 'border-red-300 bg-red-50' : 'border-zinc-200 bg-white',
            )}
          >
            <span className="text-zinc-700">Unresolved after {max} turns</span>
            <Badge>P3</Badge>
          </li>
        </ul>
      </div>
    </div>
  )
}
