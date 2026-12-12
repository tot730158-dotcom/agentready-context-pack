# AgentReady Context Pack for Confluence + Jira

Forge app (Codegeist 2026 — Apps for Software Teams; bonus: Best Agents).
Audits a Confluence space / Jira project for **AI-agent readiness** —
heading structure, stale pages (>180d), missing/thin summaries, body length,
labels — with a deterministic weighted 0–100 score, then generates
**llms.txt** + a Markdown **agent context pack**. Read-only, no external
egress, no LLM calls: Rovo narrates, the pure logic scores.

Surfaces (one `manifest.yml`): `confluence:macro`, `jira:issuePanel`,
`rovo:agent` ("AgentReady Assistant") + 3 `action` modules
(`audit-space`, `audit-project`, `generate-context-pack`).
Scoring reuses ideas from `../cognizant/agentready-fix-kit/audit.js`
(weighted score, severity-sorted fixes, llms.txt generate/validate).

## Status / verified live
- Deployed to Forge **production** and tested live on an Atlassian Cloud site.
- Verified scores at last live test: **Confluence space 63/100**,
  **Jira project 55/100** (deterministic; re-check before quoting elsewhere).
- Judge install link: _placeholder — paste the signed Forge installation
  link in the Devpost submission only; it is intentionally not committed
  to this repo (`INSTALL_LINK.txt` is gitignored)._

## Layout
- `src/lib/agentready.js` — pure logic (no Forge/network imports), unit-tested
- `src/index.js` — resolvers + Rovo action handlers (`@forge/api`, asUser)
- `src/frontend/index.jsx` — UI Kit macro/panel
- `test/agentready.test.js` — `node --test` (no deps needed)

## Local test (no Atlassian account)
```bash
npm test          # pure-logic tests, Node >= 20
```

## Deploy (needs your own Atlassian account)
Prereqs: free Atlassian Cloud dev site (Jira + Confluence, Rovo enabled),
API token from id.atlassian.com, Node LTS.
```bash
npm install -g @forge/cli
forge login                 # your email + API token, in your terminal
npm install
forge register              # replaces placeholder app.id in manifest.yml
forge lint                  # validate manifest/scopes; fix any scope renames it flags
forge deploy -e development
forge install -e development   # pick your dev site; grants read scopes
forge tunnel                # optional: live local dev against the site
```
Then: insert the **AgentReady Context Pack** macro on a Confluence page,
open any Jira issue (AgentReady panel), and chat with the
**AgentReady Assistant** Rovo agent.
Never commit API tokens or the signed install link; Forge stores none in
this repo.
