# PRD: DeflectFlow — Self-Serve Troubleshooting & Smart Escalation

| | |
|---|---|
| **Status** | Prototype v0.1 (portfolio) |
| **Owner** | Product Management |
| **Scope** | Client-side web app, zero hosting and API cost |

## 1. Problem

Enterprise IT admins hit the same provisioning, licensing and billing issues over and over. Today they either search a help center that returns whole articles, or open a ticket and wait. Tier-1 support spends most of its time pasting doc steps back to admins, and the tickets that do reach Tier-2 arrive without the steps already tried, so the first reply is "have you rebooted it?".

Generic AI chatbots make this worse in two ways: they answer confidently outside the docs, and they decide on their own when (or whether) to hand off to a human, which is the decision support leaders most need to control.

## 2. Target persona

**Priya, IT admin at a 300–2,000 seat company.** Manages phones, licenses and the vendor's billing portal alongside ten other tools. Technical, impatient, works from a ticket queue. Wants the fix in two minutes or a human who already knows what she tried.

Secondary: **Support Ops lead**, who owns deflection targets and escalation policy and needs to see which docs are missing.

## 3. Core user flows

1. **Diagnose.** In a two-pane workspace, the admin picks a product area, describes the issue (or clicks a sample scenario) on the left. Each turn returns at most 3 steps quoted from one help-doc section, the section citation, and 1–2 diagnostic questions. The right pane shows live status: turns used (N/3), each rule armed or fired, and steps tried.
2. **Resolve.** Admin clicks *That fixed it* (or types it). Session ends as **deflected** and is logged.
3. **Escalate.** A deterministic rule fires (below), or the admin clicks *Escalate to Support*. The chat loop stops and the status pane becomes an editable **Tier-2 Escalation Card**: title, category, urgency, root-cause hypothesis, steps attempted, signals, docs used. The agent can correct any field, then one click copies it (with the transcript) as Markdown for Jira.
4. **Maintain the KB.** Admin or PM views the sample docs, edits them, or pastes a public doc; sections become citable immediately.
5. **Measure.** Support Ops opens Analytics: deflection rate, average turns to resolution, top escalation reasons, and a table of doc gaps.

## 4. Escalation guardrails (deterministic, evaluated before any model call)

| Order | Rule | Fires when | Urgency |
|---|---|---|---|
| 1 | Asked for a human | User clicks *Escalate to Support* | P3 |
| 2 | Security concern | Message contains `security` | P1 |
| 3 | Service outage | Message contains `outage` | P1 |
| 4 | Billing dispute | Message contains `billing dispute` | P2 |
| 5 | Refund request | Message contains `refund` | P2 |
| 6 | Hardware replacement | Message contains `hardware replacement` | P3 |
| 7 | Unresolved after 3 turns | User replies again after 3 diagnostic turns without marking it fixed | P3 |

- Matching is whole-word and case-insensitive; first match wins.
- Rules live in one config object (`src/engine/escalation.ts`) that the UI renders and the tests exercise.
- The model never decides a handoff, never promises refunds or replacements, and never sees anything but the retrieved doc sections.
- No retrieval match → no model call; the turn is logged as a doc gap.

## 5. Non-goals (v0.1)

- Real ticket creation in Jira/Zendesk (copy-to-clipboard only).
- Authentication, multi-tenant data, or a backend. Everything is `localStorage`.
- Semantic/vector search. Retrieval is keyword-based and explainable by design.
- Account actions (resetting a phone, assigning a seat). The copilot advises; it does not act.
- Handling confidential or customer data. Public docs and made-up issues only.
- A backend key vault. Model access is bring-your-own-key (Gemini or OpenRouter); see §7.

## 6. Success metrics

| Metric | Definition | Target for a pilot |
|---|---|---|
| **Self-serve deflection rate** | Deflected ÷ (deflected + escalated) sessions | ≥ 40% in month 1 |
| **Avg. turns to resolution** | Mean diagnostic turns in deflected sessions | ≤ 2.0 |
| **Escalation quality** | Share of Tier-2 tickets needing no "what did you try?" follow-up | ≥ 80% |
| **Doc-gap closure** | Gap queries with a new doc published within 14 days | ≥ 50% |
| Guardrail | Hard-trigger topics resolved by the bot | 0 (by construction) |

## 7. Model providers (BYOK)

Offline Demo Mode is the default and needs nothing. Admins can switch to Gemini, OpenRouter or a local Ollama model in **AI provider**. OpenRouter gives one key access to many models and defaults to `openrouter/free` (free models only, lower rate limits). Whatever the provider, escalation rules run first, the model sees only retrieved sections, and a failed call (bad key, rate limit, network) falls back to the offline answer with a visible notice.

**Trade-off:** there is no server, so the key is stored in the visitor's browser (`localStorage`) and sent straight to the provider. That keeps the demo free to host and means each visitor spends their own credits, but the key is visible to anyone with that browser profile. Mitigations in the UI: masked field, plain-language warning, one-click *Clear key*. A production build would move keys behind a backend proxy with per-tenant limits.

## 8. Open questions

- **Abandoned sessions** are not logged, which inflates deflection. A production version should count a session idle for 24 h as *abandoned* and report it separately.
- **Trigger precision:** "security" also matches benign phrases ("security group", "security camera"). Do we accept false escalations as the safe failure, or add exclusion phrases?
- **Turn semantics:** is a "turn" one assistant reply (current) or one user message? Should a clarifying turn with no steps count?
- Should urgency also consider blast radius ("every phone at the site") rather than topic alone?
