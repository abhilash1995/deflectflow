import { ArrowUp, CheckCircle2, FileText, Headset, Loader2, RotateCcw, Sparkles, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { MessageView } from '../components/MessageView'
import { RulesPanel } from '../components/RulesPanel'
import { Badge, Button, Card, SectionLabel, cn } from '../components/ui'
import { QUICK_REPLIES, SCENARIOS, type Scenario } from '../data/scenarios'
import { CATEGORIES, categoryLabel } from '../data/seedDocs'
import { markResolved, newConversation, processUserMessage, requestHuman, type StepResult } from '../engine/conversation'
import type { DiagnosticProvider } from '../engine/providers'
import type { CategoryId, ConversationState, DocSection, SessionRecord } from '../types'

interface Props {
  state: ConversationState
  setState: (s: ConversationState) => void
  index: DocSection[]
  provider: DiagnosticProvider
  onSessionEnd: (r: SessionRecord) => void
}

export function DiagnoseView({ state, setState, index, provider, onSessionEnd }: Props) {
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
    if (!text.trim() || busy) return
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
  const citations = Array.from(
    new Map(state.messages.flatMap((m) => m.citations ?? []).map((c) => [c.sectionId, c])).values(),
  )

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-6">
          <div>
            <h1 className="text-sm font-semibold text-zinc-900">Guided diagnostic</h1>
            <p className="text-xs text-zinc-500">Answers come only from the loaded help docs, with the section cited.</p>
          </div>
          {state.status !== 'idle' && (
            <Button size="sm" onClick={reset}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden /> New session
            </Button>
          )}
        </header>

        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
          {state.status === 'idle' ? (
            <EmptyState
              category={state.category}
              setCategory={(c) => setState({ ...state, category: c })}
              draft={draft}
              setDraft={setDraft}
              onSubmit={onSubmit}
              onKeyDown={onKeyDown}
              onScenario={runScenario}
            />
          ) : (
            <div className="mx-auto max-w-3xl space-y-5 px-6 py-6">
              {state.messages.map((m) => (
                <MessageView key={m.id} message={m} />
              ))}
              {busy && (
                <div className="flex items-center gap-2 pl-9 text-xs text-zinc-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Checking the help docs…
                </div>
              )}
              {canAct && (
                <div className="flex flex-wrap gap-2 pl-9" data-testid="turn-actions">
                  <Button size="sm" className="border-emerald-200 text-emerald-700 hover:bg-emerald-50" onClick={() => apply(markResolved(state, provider.label))}>
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> That fixed it
                  </Button>
                  {QUICK_REPLIES.map((q) => (
                    <Button key={q} size="sm" variant="ghost" className="border border-dashed border-zinc-300" onClick={() => void send(q)}>
                      {q}
                    </Button>
                  ))}
                  <Button size="sm" variant="danger" onClick={() => apply(requestHuman(state, provider.label))}>
                    <Headset className="h-3.5 w-3.5" aria-hidden /> Still stuck — talk to support
                  </Button>
                </div>
              )}
              {ended && (
                <div className="flex items-center justify-between rounded-md border border-dashed border-zinc-300 px-3 py-2 text-xs text-zinc-500">
                  <span>Session ended and logged to the analytics dashboard.</span>
                  <Button size="sm" onClick={reset}>
                    Start a new session
                  </Button>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {state.status !== 'idle' && (
          <form onSubmit={onSubmit} className="shrink-0 border-t border-zinc-200 bg-white px-6 py-3">
            <div className="mx-auto flex max-w-3xl items-end gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKeyDown}
                disabled={ended || busy}
                rows={1}
                aria-label="Reply"
                placeholder={ended ? 'This session has ended.' : 'Answer the questions or describe what happened…'}
                className="max-h-32 min-h-9 flex-1 resize-none rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm placeholder:text-zinc-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-zinc-50"
              />
              <Button type="submit" variant="primary" className="h-9 w-9 px-0" disabled={ended || busy || !draft.trim()} aria-label="Send">
                <ArrowUp className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </form>
        )}
      </div>

      <aside className="scroll-thin hidden w-80 shrink-0 overflow-y-auto border-l border-zinc-200 bg-white px-5 py-5 lg:block">
        <div className="space-y-6">
          <div>
            <SectionLabel>Session</SectionLabel>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={state.status} />
              <Badge>{categoryLabel(state.category)}</Badge>
            </div>
            <div className="mt-2 text-xs text-zinc-500">
              Answering with <span className="font-medium text-zinc-700">{provider.label}</span>
            </div>
          </div>
          <RulesPanel state={state} />
          <div>
            <SectionLabel>Sections cited this session</SectionLabel>
            {citations.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-400">None yet.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {citations.map((c) => (
                  <li key={c.sectionId} className="flex items-start gap-1.5 text-xs text-zinc-600">
                    <FileText className="mt-0.5 h-3 w-3 shrink-0 text-zinc-400" aria-hidden />
                    <span>
                      {c.docTitle} › <span className="text-zinc-900">{c.heading}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}

function StatusBadge({ status }: { status: ConversationState['status'] }) {
  if (status === 'resolved') return <Badge tone="green">Deflected</Badge>
  if (status === 'escalated') return <Badge tone="red">Escalated</Badge>
  if (status === 'active') return <Badge tone="indigo">Diagnosing</Badge>
  return <Badge>Not started</Badge>
}

function EmptyState(props: {
  category: CategoryId
  setCategory: (c: CategoryId) => void
  draft: string
  setDraft: (s: string) => void
  onSubmit: (e: FormEvent) => void
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void
  onScenario: (s: Scenario) => void
}) {
  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <div className="flex items-center gap-2 text-xs font-medium text-indigo-600">
        <Sparkles className="h-3.5 w-3.5" aria-hidden /> Self-serve first, human when it matters
      </div>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900">What's going wrong?</h2>
      <p className="mt-1 text-sm text-zinc-500">Pick a product area and describe the issue. You'll get cited steps and one or two questions per turn.</p>

      <Card className="mt-6 p-4">
        <form onSubmit={props.onSubmit} className="space-y-3">
          <div role="radiogroup" aria-label="Product category" className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={props.category === c.id}
                onClick={() => props.setCategory(c.id)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                  props.category === c.id
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                    : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 hover:text-zinc-900',
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
          <textarea
            value={props.draft}
            onChange={(e) => props.setDraft(e.target.value)}
            onKeyDown={props.onKeyDown}
            rows={3}
            aria-label="Describe your issue"
            placeholder="e.g. Three phones on the 4th floor show No Service since this morning"
            className="w-full resize-none rounded-md border border-zinc-200 px-3 py-2 text-sm placeholder:text-zinc-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={!props.draft.trim()}>
              Start diagnosis <ArrowUp className="h-3.5 w-3.5" aria-hidden />
            </Button>
          </div>
        </form>
      </Card>

      <div className="mt-8">
        <div className="flex items-center gap-1.5">
          <Zap className="h-3.5 w-3.5 text-zinc-400" aria-hidden />
          <SectionLabel>Try a sample scenario</SectionLabel>
        </div>
        <div className="mt-3 grid gap-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => props.onScenario(s)}
              className="group flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-4 py-3 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
            >
              <span className="text-sm font-medium text-zinc-900">"{s.label}"</span>
              <span className="ml-4 shrink-0 text-xs text-zinc-500 group-hover:text-indigo-700">{s.expect} →</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
