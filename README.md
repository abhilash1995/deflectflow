# DeflectFlow

**A self-serve troubleshooting and smart-escalation copilot for enterprise IT admins.**
A PM portfolio prototype: grounded answers, deterministic human handoff, and deflection analytics. Runs entirely in the browser at zero hosting and API cost.

**[Live demo →](https://abhilash1995.github.io/deflectflow/)** (no sign-up or API key needed; data stays in your browser's localStorage)

[![DeflectFlow demo: the diagnostic workspace, with chat on the left and live escalation status on the right](docs/demo.gif)](https://abhilash1995.github.io/deflectflow/)

> Built as a product case study, not a production system. The interesting part is the product decisions, which are all inspectable in the UI and in about 150 lines of `src/engine/escalation.ts`.

---

## The product problem

Enterprise support has a deflection problem with two failure modes:

1. **Help centers under-deflect.** Admins get a whole article when they need step 3, give up and open a ticket that Tier-1 answers by pasting the article.
2. **AI chatbots over-deflect.** They answer outside the docs, loop on "have you tried rebooting?", and decide on their own when to hand off. The handoff is exactly the decision support leaders need to own: refunds, security and outages must reach a human immediately, and nobody should be stuck in a bot loop for ten turns.

DeflectFlow treats **diagnosis** and **escalation** as two different problems with two different tools. See the one-page [PRD](docs/PRD.md).

## What it does (4 modules)

| Module | What a reviewer sees |
|---|---|
| **Diagnose** | A two-pane copilot workspace, not a full-screen chatbot. **Left (60%):** category selector, active KB doc tags, scenario chips, a compact chat where each turn gives ≤3 steps from one cited doc section plus 1–2 diagnostic questions, and an always-visible *Escalate to Support* button. **Right (40%):** live diagnostic status (turn count `N/3`, every rule armed or fired, steps tried), which turns into the editable Tier-2 Jira ticket the moment a rule fires. |
| **Knowledge base** | 3 public sample docs (desk phone provisioning, license and seat assignment, billing portal). View, edit, restore, or paste your own Markdown; the parser shows the citable sections live. |
| **Escalation rules** | The policy table, rendered from the same config the engine runs, plus a rule tester. |
| **Analytics** | Deflection rate, avg. turns to resolution, top escalation reasons (bar chart), missing doc gaps, recent sessions. Seeded with 8 sessions; every live session is logged. *Reset Demo Data* restores the seed. |

**Try it in 30 seconds:** open the [live demo](https://abhilash1995.github.io/deflectflow/), click *"My Yealink desk phone shows Register Failed"*, press *Tried that, no change* and *Still not working* twice, and watch the right pane turn into an editable, ready-to-paste Jira ticket on the 4th reply. Then click *"I need a refund for duplicate seats"* for the instant-escalation path, and open Analytics.

## Key trade-offs

### 1. Escalation is deterministic; diagnosis can use an LLM

| | Diagnosis | Escalation |
|---|---|---|
| Cost of a wrong answer | Low: user tries a step, replies "no change" | High: refund promised, security incident looped, angry customer |
| Needs | Flexible language, good phrasing | Predictability, auditability, policy ownership |
| Owner | The model, constrained to retrieved docs | Support Ops, via a config object |
| Implementation | Offline matcher or Gemini/OpenRouter/Ollama | `evaluateEscalation()`, a pure function with unit tests |

The escalation check runs **before** any model call on every message. A model can make an answer read better; it can never keep a refund request in the bot loop. That is the core product bet: let AI do the part where being 90% right is fine, keep humans-in-the-loop decisions in code a PM can read.

### 2. Grounding over fluency

- Retrieval picks one doc section per turn; the answer cites it. The offline mode quotes the section's own steps verbatim.
- **Retrieval gate:** if nothing in the docs matches, no model is called. The user is told it isn't covered, and the query is logged as a **doc gap**, which turns failures into a docs backlog.
- Follow-up turns walk the remaining relevant sections **in the doc's own order**, so the doc author owns the troubleshooting sequence.

### 3. Short turns on purpose

Max 3 steps visible, 1–2 questions per turn. Long answers look helpful and deflect worse, because admins skim and miss the step that matters.

### 4. Zero cost, zero config

The default **Offline Demo Mode** needs no key and never fails in a live demo. Gemini or OpenRouter (bring your own key) and a local Ollama model are optional; if a call fails, that turn falls back to offline mode with a visible notice.

### Known limits (deliberate for v0.1)

- Keyword retrieval, not semantic search: phrasing that shares no words with the docs becomes a doc gap.
- Hard triggers are phrase matches, so "security camera" escalates. The safe failure is an unnecessary human, which we accept.
- Abandoned sessions aren't logged, which flatters the deflection rate (flagged on the dashboard and in the PRD).
- Data lives in `localStorage`; it is per-browser and not shared.

## Architecture

```
src/
  engine/
    escalation.ts    Rules config + evaluateEscalation() + resolution detection (pure)
    kb.ts            Markdown → citable sections; keyword ranking (TF-IDF-style, stems, synonyms)
    retrieval.ts     Picks the grounding section per turn; gap and exhaustion detection
    providers.ts     Offline / Gemini / OpenRouter / Ollama behind one interface, retrieval gate + fallback
    conversation.ts  The loop: resolved? → escalate? → one grounded diagnostic turn
    ticket.ts        Deterministic Tier-2 ticket + Jira Markdown
    analytics.ts     Deflection metrics
  data/              Sample docs, 8 seed sessions, demo scenarios
  views/             Diagnose, Knowledge base, Escalation rules, Analytics
  components/        Escalation card, rules panel, settings modal, UI primitives
tests/               Rule tests, scenario tests, jsdom UI smoke tests (Vitest)
```

Stack: React 19, Vite, Tailwind CSS v4, TypeScript (strict), Vitest. No backend, no analytics SDK, no external fonts.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # rule, scenario and UI smoke tests
npm run build    # type-check + production build to dist/
```

## Optional AI providers

Open **AI provider** (bottom-left). Settings are stored in this browser's `localStorage` only; nothing is in the code or the repo.

**Gemini (bring your own key).** Create a key in Google AI Studio and paste it. The model id is free text; it defaults to `gemini-3.8-flash`, with `gemini-4-hydrogen` as a suggestion. Check which models your key can call, and their pricing, in AI Studio. Free-tier prompts may be used by Google to improve its products, so only test with public docs and invented issues. Because the call goes straight from the browser, anyone using your deployed copy uses their own key, not yours.

**OpenRouter (bring your own key).** Pick the OpenRouter card, paste a key from your OpenRouter account, and use *Test connection*. The model id is free text in OpenRouter's `provider/model` form and defaults to `openrouter/free`, OpenRouter's router that picks an available free model per request at no cost (ids ending in `:free` are free variants of a model). Free models have lower rate limits, so a busy demo can hit a 429; that turn then falls back to offline mode. *Clear key* removes the key from this browser at once. The app calls `https://openrouter.ai/api/v1/chat/completions` directly from the page, sends the same grounded prompt as Gemini, and never sees a key on any server, because there is no server.

**BYOK trade-off.** Keeping keys client-side is what lets a static GitHub Pages demo offer real models at zero hosting cost, and it means every visitor pays with their own key. The cost: a key in `localStorage` is readable by anyone with access to that browser profile (and by any script running on the page), so set a credit limit on the key, clear it on shared machines, and don't reuse a production key. A production version would proxy calls through a backend that holds the key.

**Ollama (local).** Browsers block cross-origin requests to Ollama unless you allow the page's origin:

```bash
ollama pull llama3.2
OLLAMA_ORIGINS=http://localhost:5173 ollama serve
# allow a deployed copy too:
OLLAMA_ORIGINS=http://localhost:5173,https://your-app.vercel.app ollama serve
```

On macOS with the desktop app, set it with `launchctl setenv OLLAMA_ORIGINS "http://localhost:5173"` and restart Ollama. Calling `http://localhost` from an `https://` deployment depends on the browser's mixed-content and private-network rules, so Ollama is most reliable from `npm run dev`.

## Deploy to Vercel (free tier)

1. Push this repo to GitHub.
2. In Vercel, **Add New → Project**, import the repo.
3. Framework preset **Vite** (auto-detected). Build command `npm run build`, output directory `dist`. No environment variables.
4. Deploy. Every visitor gets their own seeded `localStorage` demo.

## What I'd do next

- Count abandoned sessions; add CSAT on deflected sessions.
- Per-trigger exclusion phrases and a precision report from escalated tickets.
- Create tickets through the Jira API instead of the clipboard.
- Semantic retrieval behind the same gate, compared against keyword retrieval on the gap log.

## License

[MIT](LICENSE) © 2026 Abhilash
