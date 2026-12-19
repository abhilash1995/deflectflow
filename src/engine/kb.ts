/**
 * Knowledge-base parsing and retrieval.
 *
 * Docs are split into sections at Markdown headings (##, ###). Each section
 * becomes one citable unit. Retrieval is a small, deterministic keyword
 * scorer (TF-IDF style with light stemming and a synonym map). It is not
 * semantic search, on purpose: every match can be explained.
 */
import type { CategoryId, DocSection, HelpDoc } from '../types'

const STOPWORDS = new Set(
  (
    'a an and are as at be been but by can could do does did for from has have how i if in into is it its ' +
    'me my no not of on or our please should so that the their them then there these this those to too up ' +
    'us was we were what when where which who why will with would you your yours just still also any some ' +
    'get got im ive dont cant isnt doesnt didnt isn doesn didn wasn aren won need want help issue problem'
  ).split(' '),
)

/** Small synonym map so admins' words reach the doc's words. */
const SYNONYMS: Record<string, string[]> = {
  regist: ['sip'],
  sip: ['regist'],
  vlan: ['network'],
  licens: ['seat'],
  seat: ['licens'],
  invoic: ['bill'],
  bill: ['invoic'],
  card: ['pay'],
  autopay: ['auto', 'pay'],
  reset: ['reboot'],
  reboot: ['reset'],
  restart: ['reboot'],
  handset: ['phone'],
}

export function stem(word: string): string {
  let w = word.toLowerCase()
  for (const suffix of ['ations', 'ation', 'ings', 'ing', 'ers', 'er', 'ed', 'es', 's']) {
    if (w.length > suffix.length + 3 && w.endsWith(suffix)) {
      w = w.slice(0, -suffix.length)
      break
    }
  }
  // Collapse a few families so "registered", "registration", "register" meet.
  if (w.startsWith('regist')) return 'regist'
  if (w.startsWith('licen')) return 'licens'
  if (w.startsWith('invoic')) return 'invoic'
  if (w.startsWith('duplic')) return 'duplic'
  if (w.startsWith('billing') || w === 'bill') return 'bill'
  if (w.startsWith('payment') || w === 'pay' || w === 'paid') return 'pay'
  return w
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[`*_>#\[\]()›]/g, ' ')
    .split(/[^a-z0-9.\-]+/)
    .map((t) => t.replace(/^[.\-]+|[.\-]+$/g, ''))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem)
}

/** Query tokens with weights: the user's own words count 1, synonyms count 0.5. */
function expand(tokens: string[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const t of tokens) out.set(t, 1)
  for (const t of tokens) for (const s of SYNONYMS[t] ?? []) if (!out.has(s)) out.set(s, 0.5)
  return out
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function cleanInline(s: string): string {
  return s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`(.+?)`/g, '$1').trim()
}

/** Split one Markdown doc into citable sections. */
export function parseSections(doc: HelpDoc): DocSection[] {
  const lines = doc.markdown.split(/\r?\n/)
  const sections: DocSection[] = []
  let heading = 'Overview'
  let buffer: string[] = []
  const seen = new Map<string, number>()

  const flush = () => {
    const body = buffer.join('\n').trim()
    buffer = []
    if (!body) return
    const steps: string[] = []
    const questions: string[] = []
    for (const raw of body.split('\n')) {
      const m = raw.match(/^\s*(?:\d+[.)]|[-*+])\s+(.*)$/)
      if (!m) continue
      const item = cleanInline(m[1])
      if (item.endsWith('?')) questions.push(item)
      else steps.push(item)
    }
    // Plain-prose docs (pasted by users) still need something citable to quote.
    if (steps.length === 0) {
      const sentences = body
        .replace(/\n+/g, ' ')
        .split(/(?<=[.!])\s+/)
        .map(cleanInline)
        .filter((s) => s.length > 20 && !s.endsWith('?') && !/^#/.test(s))
      steps.push(...sentences.slice(0, 3))
    }
    let anchor = slugify(heading) || 'section'
    const n = seen.get(anchor) ?? 0
    seen.set(anchor, n + 1)
    if (n > 0) anchor = `${anchor}-${n + 1}`
    sections.push({
      id: `${doc.id}#${anchor}`,
      docId: doc.id,
      docTitle: doc.title,
      category: doc.category,
      heading,
      anchor,
      body,
      steps,
      questions,
    })
  }

  for (const line of lines) {
    const h = line.match(/^(#{1,3})\s+(.*)$/)
    if (h) {
      if (h[1].length === 1) continue // H1 is the doc title
      flush()
      heading = cleanInline(h[2])
      continue
    }
    buffer.push(line)
  }
  flush()
  return sections
}

export function buildIndex(docs: HelpDoc[]): DocSection[] {
  return docs.flatMap(parseSections)
}

export interface ScoredSection {
  section: DocSection
  score: number
  matchedTerms: string[]
}

const NON_DIAGNOSTIC = /^(when to contact support|overview|about|contact|support)$/i

/**
 * Rank sections for a query. Heading matches count 3x. Sections in the chosen
 * category get a 1.5x boost; "Other" searches every doc equally.
 */
export function rankSections(
  query: string,
  index: DocSection[],
  opts: { category?: CategoryId; exclude?: string[]; diagnosticOnly?: boolean } = {},
): ScoredSection[] {
  const qTokens = expand(tokenize(query))
  if (qTokens.size === 0) return []

  const docFreq = new Map<string, number>()
  const sectionTokens = index.map((s) => {
    const head = tokenize(s.heading)
    const body = tokenize(s.body)
    const set = new Set([...head, ...body])
    for (const t of set) docFreq.set(t, (docFreq.get(t) ?? 0) + 1)
    return { head, body }
  })
  const N = index.length || 1
  const exclude = new Set(opts.exclude ?? [])

  const results: ScoredSection[] = []
  index.forEach((section, i) => {
    if (exclude.has(section.id)) return
    if (opts.diagnosticOnly && NON_DIAGNOSTIC.test(section.heading)) return
    const { head, body } = sectionTokens[i]
    let score = 0
    const matched: string[] = []
    for (const [q, weight] of qTokens) {
      const inHead = head.filter((t) => t === q).length
      const inBody = body.filter((t) => t === q).length
      if (inHead + inBody === 0) continue
      const idf = Math.log(1 + N / (docFreq.get(q) ?? 1))
      score += weight * idf * (3 * inHead + Math.min(inBody, 4))
      matched.push(q)
    }
    if (score === 0) return
    if (opts.category && opts.category !== 'other' && section.category === opts.category) score *= 1.5
    results.push({ section, score: Math.round(score * 100) / 100, matchedTerms: matched })
  })
  return results.sort((a, b) => b.score - a.score)
}

/** Minimum score for a section to count as an answer rather than a doc gap. */
export const MATCH_THRESHOLD = 4
