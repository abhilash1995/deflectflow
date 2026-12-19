import { Cpu, Eye, EyeOff, KeyRound, Loader2, Network, Server, ShieldAlert, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { OPENROUTER_DEFAULT_MODEL, callGemini, callOllama, callOpenRouter } from '../engine/providers'
import { DEFAULT_SETTINGS } from '../lib/storage'
import type { ProviderKind, ProviderSettings } from '../types'
import { Button, cn } from './ui'

const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-4-hydrogen']
// Only ids confirmed in OpenRouter's docs. The field stays free text.
const OPENROUTER_MODELS = [OPENROUTER_DEFAULT_MODEL]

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
  const [cleared, setCleared] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)

  // Reset the draft only when the modal opens, so "Clear key" (which saves
  // straight away) doesn't wipe other unsaved edits.
  useEffect(() => {
    if (open) {
      setDraft(settings)
      setTest({ state: 'idle' })
      setShowKey(false)
      setCleared(false)
      window.setTimeout(() => dialogRef.current?.focus(), 0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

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
        draft.provider === 'gemini'
          ? await callGemini(draft, system, msgs)
          : draft.provider === 'openrouter'
            ? await callOpenRouter(draft, system, msgs)
            : await callOllama(draft, system, msgs)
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

  const missingKey =
    (draft.provider === 'gemini' && !draft.geminiApiKey.trim()) ||
    (draft.provider === 'openrouter' && !draft.openrouterApiKey.trim())

  // Removes the saved OpenRouter key from this browser right away, not on Save.
  const clearOpenRouterKey = () => {
    const nextProvider = settings.provider === 'openrouter' ? 'offline' : settings.provider
    onSave({ ...settings, openrouterApiKey: '', provider: nextProvider })
    setDraft((d) => ({ ...d, openrouterApiKey: '' }))
    setShowKey(false)
    setTest({ state: 'idle' })
    setCleared(true)
  }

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
          <div role="radiogroup" aria-label="Provider" className="grid gap-2 sm:grid-cols-2">
            <ProviderOption kind="offline" current={draft.provider} onPick={(k) => set('provider', k)} icon={<Cpu className="h-4 w-4" />} title="Offline Demo" note="Deterministic, no key" />
            <ProviderOption kind="gemini" current={draft.provider} onPick={(k) => set('provider', k)} icon={<KeyRound className="h-4 w-4" />} title="Gemini" note="Your own Google key" />
            <ProviderOption kind="openrouter" current={draft.provider} onPick={(k) => set('provider', k)} icon={<Network className="h-4 w-4" />} title="OpenRouter" note="Your own key, many models" />
            <ProviderOption kind="ollama" current={draft.provider} onPick={(k) => set('provider', k)} icon={<Server className="h-4 w-4" />} title="Ollama" note="Local model" />
          </div>

          {draft.provider === 'offline' && (
            <p className="rounded-md bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-600">
              Keyword retrieval over the loaded docs, quoting each cited section's own steps and diagnostic questions. Always available, fully deterministic, ideal for live demos.
            </p>
          )}

          {draft.provider === 'gemini' && (
            <div className="space-y-3">
              <Field label="Gemini API key" htmlFor="gemini-key" hint="Create one in Google AI Studio. Never commit it; it is stored only in this browser.">
                <SecretField
                  id="gemini-key"
                  value={draft.geminiApiKey}
                  show={showKey}
                  onToggle={() => setShowKey((v) => !v)}
                  onChange={(v) => set('geminiApiKey', v)}
                  onClear={draft.geminiApiKey ? () => set('geminiApiKey', '') : undefined}
                  clearLabel="Clear"
                />
              </Field>
              <Field label="Model id" htmlFor="gemini-model" hint="Free text. Suggestions: gemini-3.8-flash (default), gemini-4-hydrogen. Check availability and pricing for your key in AI Studio.">
                <input
                  id="gemini-model"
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

          {draft.provider === 'openrouter' && (
            <div className="space-y-3" data-testid="openrouter-panel">
              <Field label="OpenRouter API key" htmlFor="openrouter-key" hint="Create a key in your OpenRouter account. Setting a credit limit on it caps what a leaked key can spend.">
                <SecretField
                  id="openrouter-key"
                  value={draft.openrouterApiKey}
                  show={showKey}
                  placeholder="sk-or-…"
                  onToggle={() => setShowKey((v) => !v)}
                  onChange={(v) => {
                    set('openrouterApiKey', v)
                    setCleared(false)
                  }}
                  onClear={settings.openrouterApiKey || draft.openrouterApiKey ? clearOpenRouterKey : undefined}
                  clearLabel="Clear key"
                />
                <p className="mt-1.5 text-xs" data-testid="openrouter-key-state">
                  {cleared ? (
                    <span className="text-emerald-700" role="status">Key removed from this browser.</span>
                  ) : settings.openrouterApiKey ? (
                    <span className="text-zinc-600">A key is saved in this browser{draft.openrouterApiKey !== settings.openrouterApiKey ? '; Save to replace it' : ''}.</span>
                  ) : (
                    <span className="text-zinc-500">No key saved yet.</span>
                  )}
                </p>
              </Field>
              <Field
                label="Model id"
                htmlFor="openrouter-model"
                hint="Free text, as OpenRouter lists it (provider/model). openrouter/free picks an available free model for each request at no cost; ids ending in :free are free variants. Free models have lower rate limits."
              >
                <input
                  id="openrouter-model"
                  list="openrouter-models"
                  value={draft.openrouterModel}
                  onChange={(e) => set('openrouterModel', e.target.value)}
                  spellCheck={false}
                  placeholder={OPENROUTER_DEFAULT_MODEL}
                  className="h-8 w-full rounded-md border border-zinc-200 px-2.5 font-mono text-xs focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
                <datalist id="openrouter-models">
                  {OPENROUTER_MODELS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </Field>
              <div className="flex gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                <p>
                  Your key is stored only in this browser's localStorage and is sent only to openrouter.ai. There is no DeflectFlow server. Anyone who can use this browser profile can read it, so clear it on shared machines. Some free-model providers may log prompts: test with public docs and made-up issues only.
                </p>
              </div>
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
              <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={runTest} disabled={test.state === 'running' || missingKey}>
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
              disabled={missingKey}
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

function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-zinc-700">
          {label}
        </label>
      ) : (
        <div className="mb-1 text-xs font-medium text-zinc-700">{label}</div>
      )}
      {children}
      {hint && <div className="mt-1 text-xs text-zinc-500">{hint}</div>}
    </div>
  )
}

function SecretField(props: {
  id: string
  value: string
  show: boolean
  placeholder?: string
  clearLabel: string
  onToggle: () => void
  onChange: (v: string) => void
  onClear?: () => void
}) {
  return (
    <div className="flex gap-1.5">
      <input
        id={props.id}
        type={props.show ? 'text' : 'password'}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        placeholder={props.placeholder ?? 'Paste your key'}
        className="h-8 min-w-0 flex-1 rounded-md border border-zinc-200 px-2.5 font-mono text-xs focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
      />
      <Button size="md" variant="ghost" onClick={props.onToggle} aria-label={props.show ? 'Hide key' : 'Show key'} aria-pressed={props.show}>
        {props.show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
      </Button>
      {props.onClear && (
        <Button size="md" variant="ghost" onClick={props.onClear}>
          {props.clearLabel}
        </Button>
      )}
    </div>
  )
}
