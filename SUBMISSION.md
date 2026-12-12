# AgentReady Context Pack — Codegeist 2026 Devpost Submission (DRAFT)

> **Status:** Draft, not submitted. Replace every `[TODO: …]` / `[VERIFY: …]`
> before submitting. Do not submit claims that have not been tested on the
> dev site.
> **Hackathon:** Atlassian Codegeist 2026 — https://codegeist2026.devpost.com/
> **Deadline:** 2026-12-22 12:00 PST = **2026-12-23 04:00 HKT**
> **Category:** Apps for Software Teams
> **Bonus prize entered:** Best Agents (Rovo agent)
> **Prizes (verified):** US$15,000 / US$8,000 / US$5,000 per category +
> US$1,500 bonus prizes. Judging: Technical Implementation, Design, Potential
> Impact, Originality, Presentation — 20% each.

---

## Project name

AgentReady Context Pack

## Tagline (Devpost, ≤ ~140 chars)

> Score every Jira issue and Confluence page for AI-agent readiness, then
> generate a clean context pack your coding agent can actually use.

## Category / bonus

- **Category:** Apps for Software Teams
- **Bonus:** Best Agents — the Rovo agent is a first-class entry point, not a
  chatbot bolted on: it audits, explains, and fixes context in place.

---

## Inspiration / The problem

Software teams now hand work to AI coding agents every day — but the work
itself lives in Jira issues and Confluence pages written for humans who
already have the context. The ticket says "fix the login bug" with no
reproduction steps, no acceptance criteria, and a link to a design doc that
changed three sprints ago. The agent guesses, the human re-prompts, and the
"AI productivity gain" is spent repairing missing context.

The missing piece is not a smarter model. It is **agent-ready context**:
complete, current, structured, and packaged so an agent can consume it in one
pass. Teams have linters for code and checklists for pull requests, but
nothing checks whether a ticket is ready to hand to an agent — and nothing
fixes it when it isn't.

## What it does

AgentReady Context Pack brings an agent-readiness audit into the two places
software teams already work:

1. **Readiness score in Jira.** Every issue gets a 0–100 AgentReady score in
   an issue panel, with the specific gaps listed: missing acceptance
   criteria, no reproduction steps, no linked spec, stale linked pages,
   unassigned owner, ambiguous scope. Each gap says *why it matters to an
   agent*, not just that a field is empty.
2. **One-click Context Pack.** One button generates a single structured
   Markdown pack — summary, acceptance criteria, linked Confluence excerpts
   with last-updated dates, related issues, decisions, and open questions —
   ready to paste into any coding agent, or download as `context-pack.md`.
   Stale or missing pieces are flagged inline instead of silently omitted.
3. **Rovo agent that fixes, not just chats.** Ask Rovo: *"Is PROJ-123 ready
   for an agent? Fix what's missing."* The agent runs the same audit, drafts
   acceptance criteria from the description and linked pages, suggests the
   right Confluence pages to link, and — only after you confirm — writes the
   improvements back to the issue. Every write is previewed first.
4. **Confluence freshness check.** A Confluence view lists pages linked from
   active issues that have not been updated recently, so teams fix the docs
   agents are actually reading, not the whole wiki.
5. **Team dashboard.** A Jira global page shows readiness across the backlog:
   average score, worst offenders, and how many issues are agent-ready right
   now — so leads can see whether the backlog is delegable before they
   delegate it.

No external service, no API key to bring: the audit is deterministic and runs
entirely on Forge, inside the customer's Atlassian site, respecting existing
Jira and Confluence permissions.

## How we built it

Built as a single **Atlassian Forge** app (TypeScript, UI Kit) integrating
**Jira, Confluence, and Rovo**:

| Forge module | What it does |
|---|---|
| `rovo:agent` + agent actions | The Best Agents entry: actions to audit an issue, generate a context pack, check linked-page freshness, and draft fixes. Write actions require explicit user confirmation in the conversation. |
| `jira:issuePanel` | Score ring, gap list, and "Generate Context Pack" / "Copy pack" actions on every issue. |
| `jira:globalPage` | Team dashboard: backlog readiness, distribution, lowest-scoring issues. |
| `confluence:globalPage` | Freshness view for pages linked from active issues. |
| Resolver functions (`@forge/resolver`) | Shared audit engine used by every surface, so panel, dashboard, and Rovo agent always agree on the score. |
| `@forge/api` (`requestJira`, `requestConfluence`) | Reads issues, links, and page content/metadata as the viewing user, so permissions are inherited — users only ever see context they already have access to. |
| Forge Storage API | Caches audit results and dashboard aggregates per site; no data leaves Atlassian Cloud. |
| Scheduled trigger | Optional nightly re-scan so the dashboard is fresh without anyone opening it. `[VERIFY: keep only if shipped]` |

The scoring engine is a deterministic ruleset (completeness, structure,
linkage, freshness, ownership), adapted from our earlier open-source
AgentReady work that audits public websites for AI-agent readiness
(llms.txt, robots rules for AI crawlers, structured data). Codegeist is where
that idea moves *inside* the team's own tools: same question — "can an agent
use this?" — asked of a Jira ticket instead of a website.

Design choices that matter for judging:

- **Deterministic core, agent on top.** The score never depends on an LLM, so
  it is explainable, testable, and identical in the panel and in Rovo. Rovo
  adds judgement and drafting where language helps.
- **Preview-before-write everywhere.** The app never edits an issue or page
  without showing the exact change and getting confirmation.
- **Permission-faithful.** All reads run as the viewing user; the context
  pack can only contain what that user could already open.

## Challenges we ran into

- `[VERIFY / rewrite after build]` Rovo agent actions and the issue panel had
  to share one audit engine without duplicating logic — solved by putting the
  engine behind Forge resolver functions and calling it from every surface.
- `[VERIFY]` Jira descriptions are Atlassian Document Format, not plain text;
  extracting acceptance criteria and reproduction steps reliably meant walking
  the ADF tree and handling headings, lists, and code blocks explicitly.
- `[VERIFY]` "Stale" is contextual: a two-year-old architecture decision may
  be fine, a two-month-old API spec may not. We flag age relative to the
  issue's activity and label it as a prompt to check, not an error.
- `[VERIFY]` Keeping the pack compact enough for an agent's context window
  while staying complete: excerpts are trimmed to relevant sections with
  source links and dates, never whole pages dumped verbatim.

## Accomplishments that we're proud of

- `[VERIFY each line against the deployed app before submitting]`
- One audit engine, three surfaces: Jira panel, team dashboard, and a Rovo
  agent that can audit *and* fix — with identical scores everywhere.
- A context pack an agent can consume in one paste, with staleness and gaps
  flagged inline rather than hidden.
- Zero external services and zero API keys: everything runs on Forge inside
  the site, under the user's own permissions.
- Preview-before-write on every mutation, so teams can trust the agent with
  real tickets.

## What we learned

- `[VERIFY / personalise after build]` Agents fail on missing context far
  more often than on hard reasoning; a five-minute readiness check saves the
  re-prompting loop.
- Forge's module system rewards building one shared core and many thin
  surfaces — the Rovo agent became cheap once the resolver engine existed.

## What's next for AgentReady Context Pack

- Marketplace listing with per-project scoring rules (require acceptance
  criteria for Stories, reproduction steps for Bugs).
- Bitbucket integration: check that a PR's linked issue was agent-ready, and
  attach the context pack to the PR.
- One-click handoff formats for popular coding agents (repo-level
  `AGENTS.md` / context files generated from the pack).
- Trend reporting: readiness over time per team, so "delegable backlog"
  becomes a tracked metric.
- Auto-suggested Confluence updates when a linked page contradicts a closed
  issue's resolution.

## Built with

Atlassian Forge · Forge UI Kit · Rovo (`rovo:agent`) · Jira Cloud REST API ·
Confluence Cloud REST API · TypeScript · Node.js

## Try it out / Judge installation instructions

> `[TODO: paste the Forge installation link here after deploy — see
> HUMAN_STEPS.md step 4. Judges must be able to install on their own
> Atlassian Cloud site from this link.]`

**Installation link:** `[TODO: https://… Forge install link]`

1. Open the installation link above and choose your Atlassian Cloud site
   (Jira + Confluence + Rovo enabled). Approve the requested scopes
   (read issues/pages as you; write only on your confirmed actions).
2. Open any Jira issue → find the **AgentReady** panel on the right → see the
   score and gap list.
3. Click **Generate Context Pack** → **Copy** and paste it anywhere to inspect
   the Markdown.
4. Open **Rovo** and ask: *"Audit issue [KEY] for agent readiness and draft
   the missing acceptance criteria."* Confirm the preview to write it back.
5. Jira top nav → **Apps → AgentReady** for the team dashboard; Confluence →
   **Apps → AgentReady** for the page-freshness view.
6. Suggested test data: one well-specified Story (scores high), one vague Bug
   with no reproduction steps (scores low), and one issue linked to an old
   Confluence page (freshness flag). `[TODO: confirm seeded demo project on
   dev site + keys, e.g. DEMO-1/2/3, and list them here.]`

**Demo video:** `[TODO: YouTube public URL, <5 min — see VIDEO_SCRIPT.md]`
**Source code:** `[TODO: public GitHub repo URL, if sharing]`
**Dev site (view-only, if offered):** `[TODO: site URL + what judges can see]`

---

## Devpost field checklist (delete before submitting)

- [ ] Name, tagline, category = Apps for Software Teams, bonus = Best Agents
- [ ] All `[TODO]` / `[VERIFY]` resolved; no untested claims
- [ ] Installation link tested from a clean site / incognito
- [ ] Video: public YouTube, <5:00, link pasted + plays without login
- [ ] Screenshots: issue panel, context pack, Rovo fix flow, dashboard
- [ ] "Built with" tags filled; team members added
- [ ] Submitted before **2026-12-23 04:00 HKT** (aim ≥24h early)
