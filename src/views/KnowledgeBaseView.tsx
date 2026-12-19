import { BookOpen, FilePlus2, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge, Button, Card, CardHeader, SectionLabel, cn } from '../components/ui'
import { CATEGORIES, SAMPLE_DOCS, categoryLabel } from '../data/seedDocs'
import { uid } from '../engine/conversation'
import { parseSections } from '../engine/kb'
import { Markdown } from '../lib/markdown'
import type { CategoryId, HelpDoc } from '../types'

interface Props {
  docs: HelpDoc[]
  setDocs: (d: HelpDoc[]) => void
}

type Mode = { kind: 'view' } | { kind: 'edit' } | { kind: 'new' }

const NEW_TEMPLATE = `# My help article

## Symptom or task heading

1. First step the admin should take.
2. Second step.

**Diagnostic questions**

- A question that narrows the problem down?
`

export function KnowledgeBaseView({ docs, setDocs }: Props) {
  const [selectedId, setSelectedId] = useState(docs[0]?.id ?? '')
  const [mode, setMode] = useState<Mode>({ kind: 'view' })
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<CategoryId>('other')
  const [body, setBody] = useState('')

  const selected = docs.find((d) => d.id === selectedId) ?? docs[0]
  const sections = useMemo(() => (selected ? parseSections(selected) : []), [selected])
  const draftSections = useMemo(
    () => (mode.kind === 'view' ? [] : parseSections({ id: 'draft', title, category, source: 'custom', markdown: body, updatedAt: '' })),
    [mode.kind, title, category, body],
  )

  const startEdit = () => {
    if (!selected) return
    setTitle(selected.title)
    setCategory(selected.category)
    setBody(selected.markdown)
    setMode({ kind: 'edit' })
  }
  const startNew = () => {
    setTitle('')
    setCategory('other')
    setBody(NEW_TEMPLATE)
    setMode({ kind: 'new' })
  }
  const save = () => {
    const now = new Date().toISOString()
    if (mode.kind === 'new') {
      const doc: HelpDoc = { id: uid('doc'), title: title.trim() || 'Untitled doc', category, source: 'custom', markdown: body, updatedAt: now }
      setDocs([...docs, doc])
      setSelectedId(doc.id)
    } else if (mode.kind === 'edit' && selected) {
      setDocs(docs.map((d) => (d.id === selected.id ? { ...d, title: title.trim() || d.title, category, markdown: body, updatedAt: now } : d)))
    }
    setMode({ kind: 'view' })
  }
  const remove = (id: string) => {
    const next = docs.filter((d) => d.id !== id)
    setDocs(next)
    setSelectedId(next[0]?.id ?? '')
    setMode({ kind: 'view' })
  }
  const restoreSample = (id: string) => {
    const original = SAMPLE_DOCS.find((d) => d.id === id)
    if (original) setDocs(docs.map((d) => (d.id === id ? original : d)))
  }

  const editing = mode.kind !== 'view'
  const isModifiedSample =
    selected?.source === 'sample' && SAMPLE_DOCS.find((d) => d.id === selected.id)?.markdown !== selected.markdown

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-6">
        <div>
          <h1 className="text-sm font-semibold text-zinc-900">Knowledge base</h1>
          <p className="text-xs text-zinc-500">Public sample docs plus anything you paste. The assistant can only cite what's here.</p>
        </div>
        <Button size="sm" variant="primary" onClick={startNew}>
          <FilePlus2 className="h-3.5 w-3.5" aria-hidden /> Paste your own doc
        </Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="scroll-thin w-72 shrink-0 overflow-y-auto border-r border-zinc-200 bg-white p-3" aria-label="Help docs">
          <ul className="space-y-1">
            {docs.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(d.id)
                    setMode({ kind: 'view' })
                  }}
                  className={cn(
                    'w-full rounded-md px-2.5 py-2 text-left transition-colors',
                    d.id === selected?.id && !editing ? 'bg-zinc-100' : 'hover:bg-zinc-50',
                  )}
                >
                  <div className="text-sm font-medium text-zinc-900">{d.title}</div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <Badge>{categoryLabel(d.category)}</Badge>
                    <Badge tone={d.source === 'sample' ? 'indigo' : 'green'}>{d.source === 'sample' ? 'Sample' : 'Custom'}</Badge>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {docs.length === 0 && <p className="p-2 text-xs text-zinc-500">No docs loaded. Every question will be logged as a doc gap.</p>}
        </nav>

        <div className="scroll-thin min-w-0 flex-1 overflow-y-auto p-6">
          {editing ? (
            <div className="mx-auto grid max-w-5xl gap-4 xl:grid-cols-[1fr_260px]">
              <Card>
                <CardHeader
                  title={mode.kind === 'new' ? 'Add a public help doc' : `Edit · ${selected?.title}`}
                  subtitle="Markdown. Each ## heading becomes a citable section; numbered items become steps; lines ending in ? become diagnostic questions."
                />
                <div className="space-y-3 p-4">
                  <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
                    <label className="block text-xs font-medium text-zinc-600">
                      Title
                      <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Conference room display setup"
                        className="mt-1 h-8 w-full rounded-md border border-zinc-200 px-2.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                      />
                    </label>
                    <label className="block text-xs font-medium text-zinc-600">
                      Category
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as CategoryId)}
                        className="mt-1 h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-sm focus:border-indigo-400 focus:outline-none"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <textarea
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    aria-label="Doc Markdown"
                    spellCheck={false}
                    className="h-[28rem] w-full resize-y rounded-md border border-zinc-200 p-3 font-mono text-xs leading-relaxed text-zinc-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                  <p className="text-xs text-zinc-500">Only paste public, non-confidential text. Everything stays in this browser's localStorage.</p>
                  <div className="flex justify-end gap-2">
                    <Button onClick={() => setMode({ kind: 'view' })}>Cancel</Button>
                    <Button variant="primary" onClick={save} disabled={!body.trim()}>
                      Save doc
                    </Button>
                  </div>
                </div>
              </Card>
              <SectionsList sections={draftSections} label="Sections detected (live)" />
            </div>
          ) : selected ? (
            <div className="mx-auto grid max-w-5xl gap-4 xl:grid-cols-[1fr_260px]">
              <Card>
                <CardHeader
                  title={
                    <span className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-zinc-400" aria-hidden /> {selected.title}
                    </span>
                  }
                  subtitle={`${categoryLabel(selected.category)} · updated ${new Date(selected.updatedAt).toLocaleDateString()}`}
                  right={
                    <div className="flex gap-1.5">
                      {isModifiedSample && (
                        <Button size="sm" variant="ghost" onClick={() => restoreSample(selected.id)}>
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Restore
                        </Button>
                      )}
                      <Button size="sm" onClick={startEdit}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => remove(selected.id)} aria-label={`Delete ${selected.title}`}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    </div>
                  }
                />
                <div className="px-5 py-4">
                  <Markdown source={selected.markdown} />
                </div>
              </Card>
              <SectionsList sections={sections} label="Citable sections" />
            </div>
          ) : (
            <div className="text-sm text-zinc-500">Select a doc or paste your own.</div>
          )}
        </div>
      </div>
    </div>
  )
}

function SectionsList({ sections, label }: { sections: ReturnType<typeof parseSections>; label: string }) {
  return (
    <Card className="h-fit p-4">
      <SectionLabel>{label}</SectionLabel>
      <ul className="mt-3 space-y-2">
        {sections.map((s) => (
          <li key={s.id} className="text-xs">
            <div className="font-medium text-zinc-800">{s.heading}</div>
            <div className="text-zinc-500">
              {s.steps.length} steps · {s.questions.length} questions
            </div>
          </li>
        ))}
        {sections.length === 0 && <li className="text-xs text-zinc-400">No sections yet.</li>}
      </ul>
    </Card>
  )
}
