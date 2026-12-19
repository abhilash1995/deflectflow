import { CircleDot, ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { ESCALATION_RULES } from '../engine/escalation'
import type { ConversationState } from '../types'
import { Badge, SectionLabel, cn, urgencyTone } from './ui'

/** Live view of the escalation rules for the current session. */
export function RulesPanel({ state }: { state: ConversationState }) {
  const max = ESCALATION_RULES.maxDiagnosticTurns
  const fired = state.decision?.ruleId
  const atLimit = state.diagnosticTurns >= max

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-baseline justify-between">
          <SectionLabel>Diagnostic turns</SectionLabel>
          <span className="font-mono text-lg font-semibold tabular-nums text-zinc-900" data-testid="turn-counter">
            {state.diagnosticTurns}/{max}
          </span>
        </div>
        <div
          className="mt-1.5 flex gap-1"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuenow={state.diagnosticTurns}
          aria-label="Diagnostic turns used"
        >
          {Array.from({ length: max }, (_, i) => (
            <div key={i} className={cn('h-1.5 flex-1 rounded-full', i < state.diagnosticTurns ? (atLimit ? 'bg-amber-500' : 'bg-indigo-500') : 'bg-zinc-200')} />
          ))}
        </div>
        <p className="mt-1.5 text-xs text-zinc-500">
          {atLimit && state.status === 'active'
            ? 'Limit reached. The next unresolved reply escalates.'
            : `Escalates if the user replies again after ${max} unresolved turns.`}
        </p>
      </div>

      <div>
        <SectionLabel>Escalation rules · checked on every message</SectionLabel>
        <ul className="mt-2 divide-y divide-zinc-100 rounded-md border border-zinc-200">
          {ESCALATION_RULES.hardTriggers.map((r) => (
            <RuleRow key={r.id} fired={fired === r.id} label={<code className="font-mono">"{r.phrases[0]}"</code>} urgency={r.urgency} />
          ))}
          <RuleRow fired={fired === 'manual_request'} label="Escalate to Support clicked" urgency={ESCALATION_RULES.manual.urgency} />
          <RuleRow fired={fired === 'turn_limit'} label={`Unresolved after ${max} turns`} urgency={ESCALATION_RULES.turnLimit.urgency} />
        </ul>
      </div>
    </div>
  )
}

function RuleRow({ fired, label, urgency }: { fired: boolean; label: ReactNode; urgency: Parameters<typeof urgencyTone>[0] }) {
  return (
    <li className={cn('flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs', fired && 'bg-red-50')} data-fired={fired || undefined}>
      <span className={cn('flex items-center gap-1.5', fired ? 'font-medium text-red-800' : 'text-zinc-700')}>
        {fired ? <ShieldAlert className="h-3.5 w-3.5 text-red-600" aria-hidden /> : <CircleDot className="h-3 w-3 text-zinc-300" aria-hidden />}
        {label}
      </span>
      <span className="flex items-center gap-1.5">
        <span className={cn('text-[11px]', fired ? 'font-medium text-red-700' : 'text-zinc-400')}>{fired ? 'Fired' : 'Armed'}</span>
        <Badge tone={urgencyTone(urgency)}>{urgency.split(' ')[0]}</Badge>
      </span>
    </li>
  )
}
