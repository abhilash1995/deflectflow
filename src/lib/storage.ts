/** Versioned localStorage helpers. Everything DeflectFlow keeps lives here. */
import { SAMPLE_DOCS } from '../data/seedDocs'
import { seedSessions } from '../data/seedSessions'
import type { HelpDoc, ProviderSettings, SessionRecord } from '../types'

const PREFIX = 'deflectflow:v1:'
export const KEYS = {
  docs: `${PREFIX}docs`,
  sessions: `${PREFIX}sessions`,
  settings: `${PREFIX}settings`,
} as const

export const DEFAULT_SETTINGS: ProviderSettings = {
  provider: 'offline',
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
  openrouterApiKey: '',
  openrouterModel: 'openrouter/free',
  ollamaEndpoint: 'http://localhost:11434',
  ollamaModel: 'llama3.2',
}

function safeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export function read<T>(key: string, fallback: T): T {
  const ls = safeStorage()
  if (!ls) return fallback
  try {
    const raw = ls.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function write<T>(key: string, value: T): void {
  try {
    safeStorage()?.setItem(key, JSON.stringify(value))
  } catch {
    // Quota or privacy mode: the app keeps working in memory.
  }
}

/** First load seeds sample docs and 8 historical sessions. */
export function loadDocs(): HelpDoc[] {
  const docs = read<HelpDoc[] | null>(KEYS.docs, null)
  if (docs && Array.isArray(docs)) return docs
  write(KEYS.docs, SAMPLE_DOCS)
  return SAMPLE_DOCS
}

export function loadSessions(): SessionRecord[] {
  const sessions = read<SessionRecord[] | null>(KEYS.sessions, null)
  if (sessions && Array.isArray(sessions)) return sessions
  const seeded = seedSessions()
  write(KEYS.sessions, seeded)
  return seeded
}

export function loadSettings(): ProviderSettings {
  return { ...DEFAULT_SETTINGS, ...read<Partial<ProviderSettings>>(KEYS.settings, {}) }
}

/** Resets docs and analytics to the seeded demo state. Provider settings (and any key) are kept. */
export function resetDemoData(): { docs: HelpDoc[]; sessions: SessionRecord[] } {
  const sessions = seedSessions()
  write(KEYS.docs, SAMPLE_DOCS)
  write(KEYS.sessions, sessions)
  return { docs: SAMPLE_DOCS, sessions }
}
