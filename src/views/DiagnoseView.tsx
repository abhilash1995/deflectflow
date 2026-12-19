import { ArrowUp, BookOpen, Check, CheckCircle2, CircleDashed, Headset, Loader2, RotateCcw, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { EscalationCard } from '../components/EscalationCard'
import { MessageView } from '../components/MessageView'
import { RulesPanel } from '../components/RulesPanel'
import { Badge, Button, Card, SectionLabel, cn } from '../components/ui'
import { QUICK_REPLIES, SCENARIOS, type Scenario } from '../data/scenarios'
import { CATEGORIES, categoryLabel } from '../data/seedDocs'
import { markResolved, newConversation, processUserMessage, requestHuman, type StepResult } from '../engine/conversation'
import type { DiagnosticProvider } from '../engine/providers'
import type { ConversationState, DocSection, HelpDoc, SessionRecord, TicketDraft } from '../types'

interface Props {
  state: ConversationState
  setState: (s: ConversationState) => void
  docs: HelpDoc[]
  index: DocSection[]
  provider: DiagnosticProvider
  onSessionEnd: (r: SessionRecord) => void
}

/**
 * Two-pane copilot workspace.
 * Left (60%): category, active KB docs, scenarios, compact chat, Escalate to Support.
 * Right (40%): live diagnostic status, which becomes the editable Tier-2 card when a rule fires.
 */
export function DiagnoseView({ state, setState, docs, index, provider, onSessionEnd }: Props) {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [state.messages.length, busy])

  const apply = (r: StepResult) => {
    setState(r.state)
    if (r.record) onSessionEnd(r.record)
  }

  const send = async (text: string, from?: ConversationState) => {
    const base = from ?? stateRef.current
    if (!text.trim() || busy || base.status === 'resolved' || base.status === 'escalated') return
    setDraft('')
    // Show the user's message immediately while the provider works.
    setState({ ...base, status: 'active', messages: [...base.messages, { id: 'pending', role: 'user', text: text.trim(), ts: new Date().toISOString() }] })
    setBusy(true)
    try {
      apply(await processUserMessage(base, text, { index, provider }))
    } finally {
      setBusy(false)
    }
  }

  const runScenario = (s: Scenario) => {
    if (busy) return
    const fresh = newConversation(s.category)
    setState(fresh)
    void send(s.prompt, fresh)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void send(draft)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send(draft)
    }
  }
  const reset = () => {
    setState(newConversation(state.category))
    setDraft('')
  }

  const ended = state.status === 'resolved' || state.status === 'escalated'
  const canAct = state.status === 'active' && !busy && state.diagnosticTurns > 0
  const generatedTicket = state.messages.find((m) => m.ticket)?.ticket
  const citedIds = new Set(state.messages.flatMap((m) => m.citations ?? []).map((c) => c.sectionId.split('#')[0]))
  const activeDocs = state.category === 'other' ? docs : docs.filter((d) => d.category === state.category)
  const otherDocs = docs.length - activeDocs.length

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-5">
        <div>
          <h1 className="text-sm font-semibold text-zinc-900">Diagnostic workspace</h1>
          <p className="text-xs text-zinc-500">Answers come only from the loaded help docs. Escalation rules run before every reply.</p>
        </div>
        <Button size="sm" onClick={reset} disabled={state.status === 'idle' || busy}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> New session
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* ---------------- Left pane: 60% ---------------- */}
        <section aria-label="Diagnostic chat" className="flex min-h-[32rem] min-w-0 flex-col border-zinc-200 bg-white lg:min-h-0 lg:w-3/5 lg:border-r">
          <div className="space-y-3 border-b border-zinc-100 px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <SectionLabel>Category</SectionLabel>
              <div role="radiogroup" aria-label="Product category" className="flex flex-wrap gap-1">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={state.category === c.id}
                    disabled={state.status !== 'idle'}
                    title={state.status !== 'idle' ? 'Start a new session to change category' : undefined}
                    onClick={() => setState({ ...state, category: c.id })}
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-xs font-medium transition-colors disabled:cursor-not-allowed',
                      state.category === c.id
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                        : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 disabled:opacity-50 disabled:hover:border-zinc-200',
                    )}
                  >
                    {c.short}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-testid="kb-tags">
              <SectionLabel>Active KB</SectionLabel>
              {activeDocs.map((d) => (
                <span
                  key={d.id}
                  className={cn(
                    'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px]',
                    citedIds.has(d.id) ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-zinc-200 bg-zinc-50 text-zinc-600',
                  )}
                  title={citedIds.has(d.id) ? 'Cited in this session' : 'Searched first for this category'}
                >
                  {citedIds.has(d.id) ? <Check className="h-3 w-3" aria-hidden /> : <BookOpen className="h-3 w-3 text-zinc-400" aria-hidden />}
                  {d.title}
                </span>
              ))}
              {activeDocs.length === 0 && <span className="text-[11px] text-zinc-500">No doc tagged for this category; searching all docs</span>}
              {otherDocs > 0 && activeDocs.length > 0 && <span className="text-[11px] text-zinc-400">+{otherDocs} other doc{otherDocs === 1 ? '' : 's'} searched at lower weight</span>}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="flex items-center gap-1">
                <Zap className="h-3 w-3 text-zinc-400" aria-hidden />
                <SectionLabel>Try</SectionLabel>
              </span>
              {SCENARIOS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => runScenario(s)}
                  disabled={busy}
                  title={s.expect}
                  className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-xs text-zinc-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4" aria-live="polite">
            {state.messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                <div className="text-sm font-medium text-zinc-800">What's going wrong?</div>
                <p className="mt-1 max-w-sm text-xs text-zinc-500">
                  Pick a category, describe the issue below, or click a scenario above. Each reply gives cited steps and one or two questions.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {state.messages.map((m) => (
                  <MessageView key={m.id} message={m} />
                ))}
                {busy && (
                  <div className="flex items-center gap-2 pl-9 text-xs text-zinc-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Checking the help docs…
                  </div>
                )}
                <div ref={endRef} />
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-zinc-200 px-5 py-3">
            {canAct && (
              <div className="flex flex-wrap gap-1.5" data-testid="turn-actions">
                <Button size="sm" className="border-emerald-200 text-emerald-700 hover:bg-emerald-50" onClick={() => apply(markResolved(state, provider.label))}>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> That fixed it
                </Button>
                {QUICK_REPLIES.map((q) => (
                  <Button key={q} size="sm" variant="ghost" className="border border-dashed border-zinc-300" onClick={() => void send(q)}>
                    {q}
                  </Button>
                ))}
              </div>
            )}
            {ended && (
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                <span>Session ended and logged to Analytics.</span>
                <Button size="sm" onClick={reset}>
                  Start a new session
                </Button>
              </div>
            )}
            <form onSubmit={onSubmit} className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKeyDown}
                disabled={ended || busy}
                rows={1}
                aria-label="Describe the issue or reply"
                placeholder={ended ? 'This session has ended.' : state.status === 'idle' ? `Describe a ${categoryLabel(state.category).toLowerCase()} issue…` : 'Answer the questions or say what happened…'}
                className="max-h-28 min-h-9 flex-1 resize-none rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm placeholder:text-zinc-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-zinc-50"
              />
              <Button type="submit" variant="primary" className="h-9 w-9 px-0" disabled={ended || busy || !draft.trim()} aria-label="Send">
                <ArrowUp className="h-4 w-4" aria-hidden />
              </Button>
              <Button
                variant="danger"
                className="h-9"
                disabled={state.status !== 'active' || busy}
                title={state.status === 'idle' ? 'Describe the issue first' : undefined}
                onClick={() => apply(requestHuman(state, provider.label))}
              >
                <Headset className="h-3.5 w-3.5" aria-hidden /> Escalate to Support
              </Button>
            </form>
          </div>
        </section>

        {/* ---------------- Right pane: 40% ---------------- */}
        <section aria-label="Diagnostic status" className="scroll-thin min-w-0 bg-zinc-50 p-4 lg:w-2/5 lg:overflow-y-auto">
          {state.status === 'escalated' && generatedTicket ? (
            <EscalationCard
              key={state.sessionId}
              ticket={state.editedTicket ?? generatedTicket}
              original={generatedTicket}
              onChange={(t: TicketDraft) => setState({ ...stateRef.current, editedTicket: t })}
            />
          ) : (
            <StatusPanel state={state} provider={provider} />
          )}
        </section>
      </div>
    </div>
  )
}

function StatusPanel({ state, provider }: { state: ConversationState; provider: DiagnosticProvider }) {
  const steps = state.messages.flatMap((m, i) => {
    if (m.role !== 'assistant' || !m.citations?.length) return []
    const repliedAfter = state.messages.slice(i + 1).some((n) => n.role === 'user')
    const status: 'tried' | 'current' | 'fixed' =
      state.status === 'resolved' && !repliedAfter ? 'fixed' : repliedAfter ? 'tried' : 'current'
    return [{ id: m.id, citation: m.citations[0], count: m.steps?.length ?? 0, status }]
  })
  const gaps = state.docGaps.length

  return (
    <Card>
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3">
        <div>
          <div className="text-sm font-semibold text-zinc-900">Live diagnostic status</div>
          <div className="mt-0.5 text-xs text-zinc-500">
            {categoryLabel(state.category)} · {provider.label}
          </div>
        </div>
        <StatusBadge status={state.status} />
      </div>

      <div className="space-y-5 px-4 py-4">
        {state.status === 'resolved' && (
          <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            Deflected: resolved through self-serve in {state.diagnosticTurns} turn{state.diagnosticTurns === 1 ? '' : 's'}. No ticket needed.
          </div>
        )}

        <RulesPanel state={state} />

        <div>
          <SectionLabel>Steps tried</SectionLabel>
          {steps.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-400">{gaps > 0 ? 'No matching doc section yet (logged as a doc gap).' : 'Nothing yet. Steps appear here as the docs are walked through.'}</p>
          ) : (
            <ol className="mt-2 space-y-1.5" data-testid="steps-tried">
              {steps.map((s, i) => (
                <li key={s.id} className="flex items-start gap-2 text-xs">
                  <span className="mt-0.5 font-mono text-zinc-400">{i + 1}.</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-zinc-800">{s.citation.heading}</span>
                    <span className="text-zinc-500"> · {s.count} steps · {s.citation.docTitle}</span>
                  </span>
                  {s.status === 'tried' && <Badge tone="amber">No change</Badge>}
                  {s.status === 'current' && (
                    <Badge tone="indigo">
                      <CircleDashed className="h-3 w-3" aria-hidden /> Trying
                    </Badge>
                  )}
                  {s.status === 'fixed' && <Badge tone="green">Fixed it</Badge>}
                </li>
              ))}
            </ol>
          )}
        </div>

        <p className="border-t border-zinc-100 pt-3 text-xs text-zinc-500">
          When a rule fires, this panel becomes the editable Tier-2 Jira ticket.
        </p>
      </div>
    </Card>
  )
}

function StatusBadge({ status }: { status: ConversationState['status'] }) {
  if (status === 'resolved') return <Badge tone="green">Deflected</Badge>
  if (status === 'escalated') return <Badge tone="red">Escalated</Badge>
  if (status === 'active') return <Badge tone="indigo">Diagnosing</Badge>
  return <Badge>Not started</Badge>
}
