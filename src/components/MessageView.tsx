import { AlertTriangle, CheckCircle2, FileSearch, FileText, HelpCircle, Info } from 'lucide-react'
import { useState } from 'react'
import { InlineMarkdown, Markdown } from '../lib/markdown'
import type { ChatMessage } from '../types'
import { cn } from './ui'

const VISIBLE_STEPS = 3

export function MessageView({ message }: { message: ChatMessage }) {
  const [expanded, setExpanded] = useState(false)

  if (message.role === 'user') {
    return (
      <div className="df-enter flex justify-end">
        <div className="max-w-[80%] rounded-lg rounded-br-sm bg-zinc-900 px-3.5 py-2 text-sm text-white">{message.text}</div>
      </div>
    )
  }

  if (message.role === 'system') {
    const resolved = !message.ticket
    return (
      <div className="df-enter">
        <div
          className={cn(
            'flex items-start gap-2 rounded-md border px-3 py-2 text-sm',
            resolved ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900',
          )}
        >
          {resolved ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
          <span>
            {message.text}
            {message.ticket && <span className="mt-1 block text-xs font-medium">The Tier-2 ticket is ready to review and edit in the panel on the right.</span>}
          </span>
        </div>
      </div>
    )
  }

  const steps = message.steps ?? []
  const shown = expanded ? steps : steps.slice(0, VISIBLE_STEPS)
  const isStructured = steps.length > 0 || (message.questions?.length ?? 0) > 0

  return (
    <div className="df-enter flex gap-3">
      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-600 text-[11px] font-semibold text-white">DF</div>
      <div className="min-w-0 flex-1 space-y-2.5">
        {message.notice && (
          <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            {message.notice}
          </div>
        )}

        {message.gap && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-500">
            <FileSearch className="h-3.5 w-3.5" aria-hidden /> No matching help-doc section · logged as a doc gap
          </div>
        )}

        <div className="text-sm leading-relaxed text-zinc-800">
          {isStructured ? <InlineMarkdown text={message.text} /> : <Markdown source={message.text} compact />}
        </div>

        {shown.length > 0 && (
          <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-700 marker:font-medium marker:text-zinc-400">
            {shown.map((s, i) => (
              <li key={i} className="pl-0.5">{s}</li>
            ))}
          </ol>
        )}
        {steps.length > VISIBLE_STEPS && (
          <button type="button" className="text-xs font-medium text-indigo-600 hover:text-indigo-500" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Show fewer steps' : `Show all ${steps.length} steps`}
          </button>
        )}

        {message.questions && message.questions.length > 0 && (
          <div className="rounded-md border border-indigo-100 bg-indigo-50/60 px-3 py-2">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-indigo-700">
              <HelpCircle className="h-3.5 w-3.5" aria-hidden /> To narrow it down
            </div>
            <ul className="space-y-0.5 text-sm text-zinc-800">
              {message.questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {message.citations?.map((c) => (
            <span
              key={c.sectionId}
              className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] text-zinc-600"
              title={`Cited from ${c.docTitle} › ${c.heading}`}
            >
              <FileText className="h-3 w-3 text-zinc-400" aria-hidden />
              {c.docTitle} › <span className="font-medium text-zinc-800">{c.heading}</span>
            </span>
          ))}
          {message.provider && <span className="text-[11px] text-zinc-400">{message.provider}</span>}
        </div>
      </div>
    </div>
  )
}
