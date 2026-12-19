/**
 * Diagnostic answer providers.
 *
 * Every provider receives the same retrieved sections and must answer only
 * from them. Escalation is decided before a provider is ever called, so a
 * model can phrase an answer but can never decide whether a human takes over.
 */
import type { Citation, ConversationState, ProviderSettings } from '../types'
import type { ScoredSection } from './kb'
import type { Selection } from './retrieval'

export interface ProviderReply {
  text: string
  steps?: string[]
  questions?: string[]
  citations: Citation[]
  gap: boolean
  provider: string
  notice?: string
}

export interface ProviderInput {
  state: ConversationState
  latestUserMessage: string
  selection: Selection
}

export interface DiagnosticProvider {
  id: ProviderSettings['provider']
  label: string
  respond(input: ProviderInput): Promise<ProviderReply>
}

export function toCitation(s: ScoredSection): Citation {
  return { sectionId: s.section.id, docTitle: s.section.docTitle, heading: s.section.heading }
}

const GAP_QUESTIONS = [
  'What exact error message or screen do you see?',
  'Which area is this closest to: desk phones, licenses and seats, or billing?',
]

/* ------------------------------------------------------------------ */
/* Offline Demo Mode: deterministic, quotes the doc verbatim.          */
/* ------------------------------------------------------------------ */

export function offlineReply({ state, selection }: ProviderInput): ProviderReply {
  const provider = 'Offline Demo Mode'
  if (selection.gap) {
    return {
      text: "I couldn't find this in the loaded help docs, so I won't guess. I've logged it as a doc gap for the team.",
      questions: GAP_QUESTIONS,
      citations: [],
      gap: true,
      provider,
    }
  }
  if (selection.exhausted || !selection.primary) {
    return {
      text: "I've covered every relevant section of the help docs for this issue. If it's still not working, the next step is a human.",
      questions: ['Did any of the earlier steps change what you see?'],
      citations: [],
      gap: false,
      provider,
    }
  }
  const s = selection.primary.section
  const lead =
    state.diagnosticTurns === 0
      ? `This matches **${s.heading}** in the ${s.docTitle} guide. Try these steps:`
      : `Next, the docs point to **${s.heading}**:`
  const questions = s.questions.length > 0 ? s.questions.slice(0, 2) : ['Did that change anything? If not, what do you see now?']
  return {
    text: lead,
    steps: s.steps,
    questions,
    citations: [toCitation(selection.primary)],
    gap: false,
    provider,
  }
}

export const offlineProvider: DiagnosticProvider = {
  id: 'offline',
  label: 'Offline Demo Mode',
  respond: async (input) => offlineReply(input),
}

/* ------------------------------------------------------------------ */
/* LLM prompt shared by Gemini, OpenRouter and Ollama.                 */
/* ------------------------------------------------------------------ */

export function buildSystemPrompt(selection: Selection): string {
  const sections = [selection.primary, ...selection.supporting].filter(Boolean) as ScoredSection[]
  const context = sections
    .map((s, i) => `[S${i + 1}] ${s.section.docTitle} › ${s.section.heading}\n${s.section.body}`)
    .join('\n\n---\n\n')
  return [
    'You are DeflectFlow, a troubleshooting assistant for enterprise IT admins.',
    'Rules you must follow:',
    '1. Answer ONLY from the help-doc sections below. Never invent settings, menus, numbers or policies.',
    '2. Cite the section you used inline as (Doc title › Section heading).',
    '3. Give at most 3 short numbered steps, then ask 1 or 2 short diagnostic questions.',
    '4. Keep the whole reply under 110 words. No greetings, no filler.',
    '5. If the sections do not answer the question, say "That isn\'t covered in the loaded help docs." and ask one clarifying question.',
    '6. Never promise refunds, credits, replacements or timelines. Never say you are escalating; the app decides that.',
    '',
    'Help-doc sections:',
    context,
  ].join('\n')
}

function chatHistory(state: ConversationState, latest: string): { role: 'user' | 'assistant'; content: string }[] {
  const history = state.messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-6)
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.role === 'assistant' ? [m.text, ...(m.steps ?? []), ...(m.questions ?? [])].join('\n') : m.text,
    }))
  const last = history[history.length - 1]
  if (!last || last.role !== 'user' || last.content !== latest) history.push({ role: 'user', content: latest })
  // Chat APIs expect the history to open with a user turn.
  while (history.length > 1 && history[0].role !== 'user') history.shift()
  return history
}

async function withTimeout<T>(p: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), ms)
  try {
    return await p(ctrl.signal)
  } finally {
    clearTimeout(t)
  }
}

/* ------------------------------------------------------------------ */
/* Gemini (BYOK). Key lives only in this browser's localStorage.       */
/* ------------------------------------------------------------------ */

export async function callGemini(
  settings: Pick<ProviderSettings, 'geminiApiKey' | 'geminiModel'>,
  system: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
): Promise<string> {
  if (!settings.geminiApiKey.trim()) throw new Error('No Gemini API key set')
  const model = encodeURIComponent(settings.geminiModel.trim() || 'gemini-3.8-flash')
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
  const res = await withTimeout(
    (signal) =>
      fetch(url, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.geminiApiKey.trim() },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
          generationConfig: { temperature: 0.2, maxOutputTokens: 1024 },
        }),
      }),
    30000,
  )
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Gemini returned ${res.status}${detail ? `: ${detail.slice(0, 160)}` : ''}`)
  }
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] }
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('')
    .trim()
  if (!text) throw new Error('Gemini returned an empty answer')
  return text
}

/* ------------------------------------------------------------------ */
/* OpenRouter (BYOK). Key lives only in this browser's localStorage.   */
/* OpenAI-compatible chat completions, called straight from the page.  */
/* ------------------------------------------------------------------ */

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'
export const OPENROUTER_DEFAULT_MODEL = 'openrouter/free'

/** Turns an OpenRouter error status into a sentence an admin can act on. */
export function openRouterErrorMessage(status: number, detail?: string): string {
  const base =
    status === 401
      ? 'OpenRouter rejected the API key (401). Check it was pasted in full and is not disabled.'
      : status === 402
        ? 'OpenRouter says this key has no credits left (402). Use a free model such as openrouter/free, or add credits.'
        : status === 403
          ? 'OpenRouter refused the request (403): a key limit, guardrail or moderation rule blocked it.'
          : status === 404
            ? 'OpenRouter could not find that model (404). Check the model id on openrouter.ai/models.'
            : status === 408 || status === 504
              ? `OpenRouter timed out (${status}). Try again or pick another model.`
              : status === 429
                ? 'OpenRouter rate limit reached (429). Free models have lower limits; wait a minute and try again.'
                : status === 502 || status === 503
                  ? `No OpenRouter provider could serve this model right now (${status}). Try again or pick another model.`
                  : `OpenRouter returned ${status}.`
  const clean = detail?.trim()
  return clean && status !== 401 ? `${base} ${clean.slice(0, 160)}` : base
}

export async function callOpenRouter(
  settings: Pick<ProviderSettings, 'openrouterApiKey' | 'openrouterModel'>,
  system: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
): Promise<string> {
  const key = settings.openrouterApiKey.trim()
  if (!key) throw new Error('No OpenRouter API key set')
  let res: Response
  try {
    res = await withTimeout(
      (signal) =>
        fetch(OPENROUTER_URL, {
          method: 'POST',
          signal,
          // Only standard headers: optional attribution headers add CORS preflight risk.
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: settings.openrouterModel.trim() || OPENROUTER_DEFAULT_MODEL,
            temperature: 0.2,
            max_tokens: 1024,
            messages: [{ role: 'system', content: system }, ...messages],
          }),
        }),
      45000,
    )
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw new Error('OpenRouter timed out after 45 s')
    throw new Error(
      "The browser couldn't complete the request to OpenRouter. Check the key was pasted in full, then your connection; some networks and extensions block openrouter.ai.",
    )
  }
  type Body = {
    error?: { code?: number; message?: string }
    choices?: { message?: { content?: string | null }; finish_reason?: string; error?: { code?: number; message?: string } }[]
  }
  const data = (await res.json().catch(() => ({}))) as Body
  if (!res.ok) throw new Error(openRouterErrorMessage(res.status, data.error?.message))
  // OpenRouter can report a failure with HTTP 200 once a provider has accepted the request.
  const failure = data.error ?? data.choices?.[0]?.error
  if (failure) throw new Error(openRouterErrorMessage(failure.code ?? 500, failure.message))
  const text = data.choices?.[0]?.message?.content?.trim()
  if (!text) throw new Error('OpenRouter returned an empty answer')
  return text
}

/* ------------------------------------------------------------------ */
/* Ollama (local). Needs OLLAMA_ORIGINS set for browser CORS.          */
/* ------------------------------------------------------------------ */

export async function callOllama(
  settings: Pick<ProviderSettings, 'ollamaEndpoint' | 'ollamaModel'>,
  system: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
): Promise<string> {
  const base = (settings.ollamaEndpoint.trim() || 'http://localhost:11434').replace(/\/+$/, '')
  const res = await withTimeout(
    (signal) =>
      fetch(`${base}/api/chat`, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: settings.ollamaModel.trim() || 'llama3.2',
          stream: false,
          options: { temperature: 0.2 },
          messages: [{ role: 'system', content: system }, ...messages],
        }),
      }),
    60000,
  )
  if (!res.ok) throw new Error(`Ollama returned ${res.status}`)
  const data = (await res.json()) as { message?: { content?: string } }
  const text = data.message?.content?.trim()
  if (!text) throw new Error('Ollama returned an empty answer')
  return text
}

/* ------------------------------------------------------------------ */
/* LLM provider wrapper with retrieval gate and offline fallback.      */
/* ------------------------------------------------------------------ */

function llmProvider(
  id: 'gemini' | 'openrouter' | 'ollama',
  label: string,
  call: (system: string, msgs: { role: 'user' | 'assistant'; content: string }[]) => Promise<string>,
): DiagnosticProvider {
  return {
    id,
    label,
    async respond(input) {
      // Retrieval gate: with no grounding there is nothing to send to a model.
      if (input.selection.gap || input.selection.exhausted || !input.selection.primary) {
        return { ...offlineReply(input), provider: `${label} (retrieval gate)` }
      }
      try {
        const text = await call(buildSystemPrompt(input.selection), chatHistory(input.state, input.latestUserMessage))
        return {
          text,
          citations: [input.selection.primary, ...input.selection.supporting.slice(0, 1)].map(toCitation),
          gap: false,
          provider: label,
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err)
        return {
          ...offlineReply(input),
          notice: `${label} call failed (${reason}). Answered in Offline Demo Mode instead.`,
        }
      }
    },
  }
}

export function createProvider(settings: ProviderSettings): DiagnosticProvider {
  if (settings.provider === 'gemini') {
    return llmProvider('gemini', `Gemini · ${settings.geminiModel || 'gemini-3.8-flash'}`, (s, m) => callGemini(settings, s, m))
  }
  if (settings.provider === 'openrouter') {
    return llmProvider(
      'openrouter',
      `OpenRouter · ${settings.openrouterModel || OPENROUTER_DEFAULT_MODEL}`,
      (s, m) => callOpenRouter(settings, s, m),
    )
  }
  if (settings.provider === 'ollama') {
    return llmProvider('ollama', `Ollama · ${settings.ollamaModel || 'llama3.2'}`, (s, m) => callOllama(settings, s, m))
  }
  return offlineProvider
}
