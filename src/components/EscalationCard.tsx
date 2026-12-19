import { Check, ClipboardCopy, LifeBuoy } from 'lucide-react'
import { useState } from 'react'
import { ticketToMarkdown } from '../engine/ticket'
import type { TicketDraft } from '../types'
import { Badge, Button, SectionLabel, urgencyTone } from './ui'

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
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export function EscalationCard({ ticket }: { ticket: TicketDraft }) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle')
  const [showMd, setShowMd] = useState(false)
  const md = ticketToMarkdown(ticket)

  const onCopy = async () => {
    const ok = await copyText(md)
    setCopied(ok ? 'ok' : 'fail')
    if (!ok) setShowMd(true)
    window.setTimeout(() => setCopied('idle'), 2000)
  }

  return (
    <div className="df-enter overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm" data-testid="escalation-card">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-600">
          <LifeBuoy className="h-3.5 w-3.5 text-indigo-600" aria-hidden />
          Tier-2 Support Escalation
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => setShowMd((v) => !v)}>
            {showMd ? 'Hide Markdown' : 'View Markdown'}
          </Button>
          <Button size="sm" variant="primary" onClick={onCopy} aria-live="polite">
            {copied === 'ok' ? <Check className="h-3.5 w-3.5" aria-hidden /> : <ClipboardCopy className="h-3.5 w-3.5" aria-hidden />}
            {copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Copy blocked: select below' : 'Copy for Jira (Markdown)'}
          </Button>
        </div>
      </div>

      <div className="space-y-4 px-4 py-4">
        <div>
          <SectionLabel>Ticket title</SectionLabel>
          <div className="mt-1 text-sm font-semibold text-zinc-900">{ticket.title}</div>
        </div>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <dt><SectionLabel>Category</SectionLabel></dt>
            <dd className="mt-1 text-sm text-zinc-800">{ticket.category}</dd>
          </div>
          <div>
            <dt><SectionLabel>Urgency</SectionLabel></dt>
            <dd className="mt-1"><Badge tone={urgencyTone(ticket.urgency)}>{ticket.urgency}</Badge></dd>
          </div>
          <div>
            <dt><SectionLabel>Escalation trigger</SectionLabel></dt>
            <dd className="mt-1 text-sm text-zinc-800">{ticket.trigger.split(':')[0]}</dd>
          </div>
        </dl>

        <div>
          <SectionLabel>Root-cause hypothesis</SectionLabel>
          <p className="mt-1 text-sm leading-relaxed text-zinc-700">{ticket.rootCauseHypothesis}</p>
        </div>

        <div>
          <SectionLabel>Steps already attempted</SectionLabel>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-zinc-700 marker:text-zinc-400">
            {ticket.stepsAttempted.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </div>

        {(ticket.signals.length > 0 || ticket.citations.length > 0) && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ticket.signals.length > 0 && (
              <div>
                <SectionLabel>Signals</SectionLabel>
                <div className="mt-1 flex flex-wrap gap-1">
                  {ticket.signals.map((s) => (
                    <Badge key={s}>{s}</Badge>
                  ))}
                </div>
              </div>
            )}
            {ticket.citations.length > 0 && (
              <div>
                <SectionLabel>Docs used</SectionLabel>
                <ul className="mt-1 space-y-0.5 text-xs text-zinc-600">
                  {ticket.citations.map((c) => (
                    <li key={c.sectionId}>
                      {c.docTitle} › <span className="text-zinc-800">{c.heading}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {showMd && (
          <textarea
            readOnly
            value={md}
            aria-label="Ticket Markdown"
            className="h-56 w-full resize-y rounded-md border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-700 focus:outline-indigo-500"
            onFocus={(e) => e.currentTarget.select()}
          />
        )}
      </div>
    </div>
  )
}
