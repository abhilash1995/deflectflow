import { Cpu, Eye, EyeOff, KeyRound, Loader2, Server, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { callGemini, callOllama } from '../engine/providers'
import { DEFAULT_SETTINGS } from '../lib/storage'
import type { ProviderKind, ProviderSettings } from '../types'
import { Button, cn } from './ui'

const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-4-hydrogen']

interface Props {
  open: boolean
  settings: ProviderSettings
  onClose: () => void
  onSave: (s: ProviderSettings) => void
}

export function SettingsModal({ open, settings, onClose, onSave }: Props) {
  const [draft, setDraft] = useState(settings)
  const [showKey, setShowKey] = useState(false)
  const [test, setTest] = useState<{ state: 'idle' | 'running' | 'ok' | 'fail'; message?: string }>({ state: 'idle' })
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) {
      setDraft(settings)
      setTest({ state: 'idle' })
      setShowKey(false)
      window.setTimeout(() => dialogRef.current?.focus(), 0)
    }
  }, [open, settings])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const set = <K extends keyof ProviderSettings>(k: K, v: ProviderSettings[K]) => {
    setDraft((d) => ({ ...d, [k]: v }))
    setTest({ state: 'idle' })
  }

  const runTest = async () => {
    setTest({ state: 'running' })
    const system = 'Reply with the single word OK.'
    const msgs = [{ role: 'user' as const, content: 'Connection test' }]
    try {
      const text =
        draft.provider === 'gemini' ? await callGemini(draft, system, msgs) : await callOllama(draft, system, msgs)
      setTest({ state: 'ok', message: `Connected. Model replied: "${text.slice(0, 40)}"` })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const hint =
        draft.provider === 'ollama' && /fetch|network|load failed/i.test(msg)
          ? ' Is Ollama running, and is OLLAMA_ORIGINS set to allow this page? See README.'
          : ''
      setTest({ state: 'fail', message: `${msg}${hint}` })
    }
  }

  const geminiMissingKey = draft.provider === 'gemini' && !draft.geminiApiKey.trim()

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-zinc-900/30 p-4 pt-[8vh] backdrop-blur-[1px]" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(e) => e.stopPropagation()}
        className="df-enter w-full max-w-xl rounded-xl border border-zinc-200 bg-white shadow-xl outline-none"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5">
          <div>
            <h2 id="settings-title" className="text-sm font-semibold text-zinc-900">AI provider</h2>
            <p className="text-xs text-zinc-500">Offline mode needs nothing. Keys stay in this browser's localStorage only.</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close settings">
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div role="radiogroup" aria-label="Provider" className="grid gap-2 sm:grid-cols-3">
            <ProviderOption kind="offline" current={draft.provider} onPick={(k) => set('provider', k)} icon={<Cpu className="h-4 w-4" />} title="Offline Demo" note="Deterministic, no key" />
            <ProviderOption kind="gemini" current={draft.provider} onPick={(k) => set('provider', k)} icon={<KeyRound className="h-4 w-4" />} title="Gemini" note="Your own API key" />
            <ProviderOption kind="ollama" current={draft.provider} onPick={(k) => set('provider', k)} icon={<Server className="h-4 w-4" />} title="Ollama" note="Local model" />
          </div>

          {draft.provider === 'offline' && (
            <p className="rounded-md bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-600">
              Keyword retrieval over the loaded docs, quoting each cited section's own steps and diagnostic questions. Always available, fully deterministic, ideal for live demos.
            </p>
          )}

          {draft.provider === 'gemini' && (
            <div className="space-y-3">
              <Field label="Gemini API key" hint="Create one in Google AI Studio. Never commit it; it is stored only in this browser.">
                <div className="flex gap-1.5">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={draft.geminiApiKey}
                    onChange={(e) => set('geminiApiKey', e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Paste your key"
                    className="h-8 flex-1 rounded-md border border-zinc-200 px-2.5 font-mono text-xs focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                  <Button size="md" variant="ghost" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? 'Hide key' : 'Show key'}>
                    {showKey ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                  </Button>
                  {draft.geminiApiKey && (
                    <Button size="md" variant="ghost" onClick={() => set('geminiApiKey', '')}>
                      Clear
                    </Button>
                  )}
                </div>
              </Field>
              <Field label="Model id" hint="Free text. Suggestions: gemini-3.8-flash (default), gemini-4-hydrogen. Check availability and pricing for your key in AI Studio.">
                <input
                  list="gemini-models"
                  value={draft.geminiModel}
                  onChange={(e) => set('geminiModel', e.target.value)}
                  spellCheck={false}
                  className="h-8 w-full rounded-md border border-zinc-200 px-2.5 font-mono text-xs focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
                <datalist id="gemini-models">
                  {GEMINI_MODELS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </Field>
              <p className="rounded-md bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
                Free-tier prompts may be used by Google to improve its products. Test only with public docs and made-up issues, never customer data.
              </p>
            </div>
          )}

          {draft.provider === 'ollama' && (
            <div className="space-y-3">
              <Field label="Endpoint">
                <input
                  value={draft.ollamaEndpoint}
                  onChange={(e) => set('ollamaEndpoint', e.target.value)}
                  spellCheck={false}
                  className="h-8 w-full rounded-md border border-zinc-200 px-2.5 font-mono text-xs focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </Field>
              <Field label="Model" hint="Any model you have pulled, e.g. run: ollama pull llama3.2">
                <input
                  value={draft.ollamaModel}
                  onChange={(e) => set('ollamaModel', e.target.value)}
                  spellCheck={false}
                  className="h-8 w-full rounded-md border border-zinc-200 px-2.5 font-mono text-xs focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </Field>
              <p className="rounded-md bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-600">
                Browsers block cross-origin calls to Ollama by default. Start it with{' '}
                <code className="font-mono">OLLAMA_ORIGINS=http://localhost:5173 ollama serve</code> (add your deployed URL if you use one).
              </p>
            </div>
          )}

          {draft.provider !== 'offline' && (
            <div className="flex items-start gap-2">
              <Button size="sm" onClick={runTest} disabled={test.state === 'running' || geminiMissingKey}>
                {test.state === 'running' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                Test connection
              </Button>
              {test.message && (
                <p className={cn('pt-1 text-xs', test.state === 'ok' ? 'text-emerald-700' : 'text-red-700')} role="status">
                  {test.message}
                </p>
              )}
            </div>
          )}

          <p className="text-xs text-zinc-500">
            Whatever you pick, escalation rules run first and the model only sees retrieved doc sections. If a call fails, the turn falls back to Offline Demo Mode.
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-100 px-5 py-3">
          <Button variant="ghost" size="sm" onClick={() => setDraft({ ...DEFAULT_SETTINGS })}>
            Restore defaults
          </Button>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="primary"
              disabled={geminiMissingKey}
              onClick={() => {
                onSave(draft)
                onClose()
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ProviderOption(props: { kind: ProviderKind; current: ProviderKind; onPick: (k: ProviderKind) => void; icon: ReactNode; title: string; note: string }) {
  const active = props.kind === props.current
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={() => props.onPick(props.kind)}
      className={cn(
        'rounded-lg border px-3 py-2.5 text-left transition-colors',
        active ? 'border-indigo-400 bg-indigo-50/60 ring-1 ring-indigo-400' : 'border-zinc-200 hover:border-zinc-300',
      )}
    >
      <div className={cn('flex items-center gap-1.5 text-sm font-medium', active ? 'text-indigo-700' : 'text-zinc-800')}>
        {props.icon}
        {props.title}
      </div>
      <div className="mt-0.5 text-xs text-zinc-500">{props.note}</div>
    </button>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-zinc-700">{label}</div>
      {children}
      {hint && <div className="mt-1 text-xs text-zinc-500">{hint}</div>}
    </div>
  )
}
