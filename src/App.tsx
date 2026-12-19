import { BarChart3, BookOpen, MessageSquareText, Settings2, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { SettingsModal } from './components/SettingsModal'
import { cn } from './components/ui'
import { newConversation } from './engine/conversation'
import { buildIndex } from './engine/kb'
import { createProvider } from './engine/providers'
import { KEYS, loadDocs, loadSessions, loadSettings, resetDemoData, write } from './lib/storage'
import type { ConversationState, HelpDoc, ProviderKind, ProviderSettings, SessionRecord } from './types'
import { AnalyticsView } from './views/AnalyticsView'
import { DiagnoseView } from './views/DiagnoseView'
import { KnowledgeBaseView } from './views/KnowledgeBaseView'
import { RulesView } from './views/RulesView'

const PROVIDER_SHORT: Record<ProviderKind, string> = { offline: 'Offline', gemini: 'Gemini', openrouter: 'OpenRouter', ollama: 'Ollama' }

type View = 'diagnose' | 'kb' | 'rules' | 'analytics'

export default function App() {
  const [view, setView] = useState<View>('diagnose')
  const [docs, setDocsState] = useState<HelpDoc[]>(loadDocs)
  const [sessions, setSessions] = useState<SessionRecord[]>(loadSessions)
  const [settings, setSettingsState] = useState<ProviderSettings>(loadSettings)
  const [conversation, setConversation] = useState<ConversationState>(() => newConversation('phones'))
  const [settingsOpen, setSettingsOpen] = useState(false)

  const index = useMemo(() => buildIndex(docs), [docs])
  const provider = useMemo(() => createProvider(settings), [settings])

  useEffect(() => write(KEYS.docs, docs), [docs])
  useEffect(() => write(KEYS.sessions, sessions), [sessions])
  useEffect(() => write(KEYS.settings, settings), [settings])

  const logSession = useCallback((r: SessionRecord) => {
    setSessions((prev) => [...prev.filter((s) => s.id !== r.id), r])
  }, [])

  const reset = () => {
    const seeded = resetDemoData()
    setDocsState(seeded.docs)
    setSessions(seeded.sessions)
    setConversation(newConversation('phones'))
  }

  const providerTone = settings.provider === 'offline' ? 'bg-emerald-500' : 'bg-indigo-500'

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200 bg-zinc-50">
        <div className="flex h-14 items-center gap-2 border-b border-zinc-200 px-4">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-6 w-6" />
          <div>
            <div className="text-sm font-semibold tracking-tight text-zinc-900">DeflectFlow</div>
            <div className="text-[10px] uppercase tracking-wider text-zinc-400">Self-serve copilot</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 p-2" aria-label="Main">
          <NavItem icon={<MessageSquareText className="h-4 w-4" />} label="Diagnose" active={view === 'diagnose'} onClick={() => setView('diagnose')} />
          <NavItem icon={<BookOpen className="h-4 w-4" />} label="Knowledge base" active={view === 'kb'} onClick={() => setView('kb')} count={docs.length} />
          <NavItem icon={<ShieldCheck className="h-4 w-4" />} label="Escalation rules" active={view === 'rules'} onClick={() => setView('rules')} />
          <NavItem icon={<BarChart3 className="h-4 w-4" />} label="Analytics" active={view === 'analytics'} onClick={() => setView('analytics')} count={sessions.length} />
        </nav>
        <div className="border-t border-zinc-200 p-2">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <Settings2 className="h-4 w-4" aria-hidden />
            <span className="flex-1">AI provider</span>
            <span className="flex items-center gap-1 text-[11px] text-zinc-500">
              <span className={cn('h-1.5 w-1.5 rounded-full', providerTone)} />
              {PROVIDER_SHORT[settings.provider]}
            </span>
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 bg-zinc-50">
        {view === 'diagnose' && (
          <DiagnoseView state={conversation} setState={setConversation} docs={docs} index={index} provider={provider} onSessionEnd={logSession} />
        )}
        {view === 'kb' && <KnowledgeBaseView docs={docs} setDocs={setDocsState} />}
        {view === 'rules' && <RulesView />}
        {view === 'analytics' && <AnalyticsView sessions={sessions} onReset={reset} />}
      </main>

      <SettingsModal open={settingsOpen} settings={settings} onClose={() => setSettingsOpen(false)} onSave={setSettingsState} />
    </div>
  )
}

function NavItem({ icon, label, active, onClick, count }: { icon: ReactNode; label: string; active: boolean; onClick: () => void; count?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors',
        active ? 'bg-white font-medium text-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-zinc-200' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
      )}
    >
      <span className={active ? 'text-indigo-600' : 'text-zinc-400'}>{icon}</span>
      <span className="flex-1 text-left">{label}</span>
      {count !== undefined && <span className="font-mono text-[11px] tabular-nums text-zinc-400">{count}</span>}
    </button>
  )
}
