/**
 * Tiny, safe Markdown renderer. It builds React elements (never raw HTML), so
 * pasted docs and model output cannot inject markup. Supports headings,
 * ordered and unordered lists, paragraphs, **bold**, *italic* and `code`.
 */
import type { ReactNode } from 'react'

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const tok = m[0]
    const key = `${keyBase}-${i++}`
    if (tok.startsWith('**')) out.push(<strong key={key} className="font-semibold text-zinc-900">{tok.slice(2, -2)}</strong>)
    else if (tok.startsWith('`')) out.push(<code key={key} className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[0.85em] text-zinc-800">{tok.slice(1, -1)}</code>)
    else out.push(<em key={key}>{tok.slice(1, -1)}</em>)
    last = m.index + tok.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function InlineMarkdown({ text }: { text: string }) {
  return <>{inline(text, 'i')}</>
}

export function Markdown({ source, compact = false }: { source: string; compact?: boolean }) {
  const lines = source.split(/\r?\n/)
  const blocks: ReactNode[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  let para: string[] = []
  let k = 0

  const flushPara = () => {
    if (para.length) {
      blocks.push(
        <p key={`p${k++}`} className="leading-relaxed text-zinc-700">
          {inline(para.join(' '), `p${k}`)}
        </p>,
      )
      para = []
    }
  }
  const flushList = () => {
    if (!list) return
    const items = list.items.map((it, idx) => <li key={idx}>{inline(it, `l${k}-${idx}`)}</li>)
    blocks.push(
      list.ordered ? (
        <ol key={`l${k++}`} className="list-decimal space-y-1 pl-5 text-zinc-700 marker:text-zinc-400">{items}</ol>
      ) : (
        <ul key={`l${k++}`} className="list-disc space-y-1 pl-5 text-zinc-700 marker:text-zinc-400">{items}</ul>
      ),
    )
    list = null
  }

  for (const raw of lines) {
    const line = raw.trimEnd()
    const h = line.match(/^(#{1,4})\s+(.*)$/)
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/)
    const ul = line.match(/^\s*[-*+]\s+(.*)$/)
    if (h) {
      flushPara()
      flushList()
      const level = h[1].length
      const cls =
        level === 1
          ? 'text-xl font-semibold tracking-tight text-zinc-900'
          : level === 2
            ? 'pt-2 text-base font-semibold text-zinc-900'
            : 'text-sm font-semibold text-zinc-900'
      blocks.push(<div key={`h${k++}`} className={cls}>{inline(h[2], `h${k}`)}</div>)
    } else if (ol || ul) {
      flushPara()
      const ordered = Boolean(ol)
      if (!list || list.ordered !== ordered) {
        flushList()
        list = { ordered, items: [] }
      }
      list.items.push((ol ?? ul)![1])
    } else if (!line.trim()) {
      flushPara()
      flushList()
    } else {
      flushList()
      para.push(line.trim())
    }
  }
  flushPara()
  flushList()
  return <div className={compact ? 'space-y-2 text-sm' : 'space-y-3 text-sm'}>{blocks}</div>
}
