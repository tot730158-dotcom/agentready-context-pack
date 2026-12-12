# Local demo (no Atlassian account)
`npm test` — 13 pure-logic tests.
Score weights: title 10, summary 20, headings 20, freshness 20, length 15, labels 15.
Demo talking points: deterministic score (same input = same score, no LLM),
stale >180d + missing-summary + no-headings are high severity, generated
llms.txt passes validateLlmsTxt, context pack lists fixes severity-first.
Live macro/panel/Rovo demo requires forge deploy/install on a dev site (README).
