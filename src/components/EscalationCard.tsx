import { Check, ClipboardCopy, LifeBuoy, RotateCcw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { ticketToMarkdown } from '../engine/ticket'
import type { TicketDraft, Urgency } from '../types'
import { Badge, Button, SectionLabel } from './ui'

const URGENCIES: Urgency[] = ['P1 · Critical', 'P2 · High', 'P3 · Medium']

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the textarea fallback (non-secure contexts, older browsers)
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = typeof document.execCommand === 'function' && document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

const inputCls =
  'w-full rounded-md border border-zinc-200 bg-white px-2.5 text-sm text-zinc-900 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100'

interface Props {
  /** The ticket as the agent has edited it so far. */
  ticket: TicketDraft
  /** The ticket as the engine generated it, for "Reset". */
  original: TicketDraft
  onChange: (t: TicketDraft) => void
}

/** Editable Tier-2 escalation card. The engine drafts it; the agent can correct any field before copying. */
export function EscalationCard({ ticket, original, onChange }: Props) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle')
  const [showMd, setShowMd] = useState(false)
  const md = ticketToMarkdown(ticket)
  const edited = JSON.stringify(ticket) !== JSON.stringify(original)
  const set = <K extends keyof TicketDraft>(k: K, v: TicketDraft[K]) => onChange({ ...ticket, [k]: v })

  const onCopy = async () => {
    const ok = await copyText(md)
    setCopied(ok ? 'ok' : 'fail')
    if (!ok) setShowMd(true)
    window.setTimeout(() => setCopied('idle'), 2000)
  }

  return (
    <div className="df-enter flex min-h-0 flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm" data-testid="escalation-card">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
          <LifeBuoy className="h-3.5 w-3.5 text-indigo-600" aria-hidden />
          Tier-2 Jira escalation
          {edited && <Badge tone="indigo">Edited</Badge>}
        </div>
        {edited && (
          <Button size="sm" variant="ghost" onClick={() => onChange(original)}>
            <RotateCcw className="h-3 w-3" aria-hidden /> Reset
          </Button>
        )}
      </div>

      <div className="space-y-3 px-4 py-4">
        <Field label="Ticket title">
          <input aria-label="Ticket title" value={ticket.title} onChange={(e) => set('title', e.target.value)} className={`${inputCls} h-8 font-medium`} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <input aria-label="Category" value={ticket.category} onChange={(e) => set('category', e.target.value)} className={`${inputCls} h-8`} />
          </Field>
          <Field label="Urgency">
            <select aria-label="Urgency" value={ticket.urgency} onChange={(e) => set('urgency', e.target.value as Urgency)} className={`${inputCls} h-8`}>
              {URGENCIES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Escalation trigger">
          <p className="text-xs leading-relaxed text-zinc-600">{ticket.trigger}</p>
        </Field>

        <Field label="Root-cause hypothesis">
          <textarea
            aria-label="Root-cause hypothesis"
            value={ticket.rootCauseHypothesis}
            onChange={(e) => set('rootCauseHypothesis', e.target.value)}
            rows={3}
            className={`${inputCls} resize-y py-1.5 leading-relaxed`}
          />
        </Field>

        <Field label="Steps already attempted · one per line">
          <textarea
            aria-label="Steps already attempted"
            value={ticket.stepsAttempted.join('\n')}
            onChange={(e) => set('stepsAttempted', e.target.value.split('\n'))}
            rows={Math.min(6, Math.max(3, ticket.stepsAttempted.length + 1))}
            className={`${inputCls} resize-y py-1.5 leading-relaxed`}
          />
        </Field>

        {ticket.signals.length > 0 && (
          <Field label="Signals">
            <div className="flex flex-wrap gap-1">
              {ticket.signals.map((s) => (
                <Badge key={s}>{s}</Badge>
              ))}
            </div>
          </Field>
        )}
        {ticket.citations.length > 0 && (
          <Field label="Docs used">
            <ul className="space-y-0.5 text-xs text-zinc-600">
              {ticket.citations.map((c) => (
                <li key={c.sectionId}>
                  {c.docTitle} › <span className="text-zinc-800">{c.heading}</span>
                </li>
              ))}
            </ul>
          </Field>
        )}

        {showMd && (
          <textarea
            readOnly
            value={md}
            aria-label="Ticket Markdown"
            className="h-48 w-full resize-y rounded-md border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-700 focus:outline-indigo-500"
            onFocus={(e) => e.currentTarget.select()}
          />
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-zinc-100 px-4 py-2.5">
        <Button size="sm" variant="ghost" onClick={() => setShowMd((v) => !v)}>
          {showMd ? 'Hide Markdown' : 'View Markdown'}
        </Button>
        <Button size="sm" variant="primary" onClick={onCopy} aria-live="polite">
          {copied === 'ok' ? <Check className="h-3.5 w-3.5" aria-hidden /> : <ClipboardCopy className="h-3.5 w-3.5" aria-hidden />}
          {copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Copy blocked: select below' : 'Copy for Jira (Markdown)'}
        </Button>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <SectionLabel>{label}</SectionLabel>
      <div className="mt-1">{children}</div>
    </div>
  )
}
