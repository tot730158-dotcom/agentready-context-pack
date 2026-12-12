// Pure, deterministic AgentReady logic. No network, no Forge imports, no LLM.
// Reuses ideas from revenue-engine/cognizant/agentready-fix-kit/audit.js:
// weighted 0-100 scoring, severity-sorted issues with concrete fixes,
// llms.txt generation + validation. Adapted from websites to Confluence
// pages / Jira issues ("items"): headings, staleness, missing summaries.
export const STALE_DAYS = 180;
const DAY = 86400000;
const sevOrder = { high: 0, medium: 1, low: 2 };

export function stripStorageFormat(html = "") {
  return String(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}
export function extractHeadings(html = "") {
  return [...String(html).matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi)]
    .map(m => ({ level: Number(m[1]), text: stripStorageFormat(m[2]) }))
    .filter(h => h.text);
}
export function adfToText(node) { // Jira ADF -> plain text, headings preserved as lines
  if (!node || typeof node !== "object") return "";
  if (node.type === "text") return node.text || "";
  const inner = (node.content || []).map(adfToText).join(node.type === "heading" ? "" : " ");
  return ["paragraph", "heading", "listItem", "blockquote"].includes(node.type) ? inner.trim() + "\n" : inner;
}
export function adfHeadings(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (node.type === "heading") out.push({ level: node.attrs?.level || 2, text: adfToText(node).trim() });
  (node.content || []).forEach(c => adfHeadings(c, out));
  return out;
}
export function firstSummary(bodyText = "") {
  const lines = String(bodyText).split(/\n+/).map(s => s.trim()).filter(Boolean);
  const quote = lines.find(l => l.startsWith(">"));
  if (quote) return quote.replace(/^>\s*/, "");
  return lines.find(l => l.length >= 40) || "";
}
const daysOld = (updatedAt, now) => {
  const t = Date.parse(updatedAt); return Number.isNaN(t) ? null : Math.floor((now - t) / DAY);
};

// item: {id,kind:'page'|'issue',title,url,bodyText,headings:[{level,text}],updatedAt,labels:[]}
// Weights (sum 100): title 10, summary 20, headings 20, freshness 20, length 15, labels 15.
export function auditItem(item = {}, now = Date.now()) {
  const issues = [], add = (code, severity, fix) => issues.push({ code, severity, fix, itemId: item.id || null, title: item.title || "(untitled)" });
  let score = 0;
  const body = String(item.bodyText || "").trim();
  const headings = item.headings || [];
  if (String(item.title || "").trim().length >= 8) score += 10;
  else add("weak-title", "medium", "Give it a descriptive title an agent can match to a task (>= 8 chars).");
  const summary = firstSummary(body);
  if (summary.length >= 80) score += 20;
  else if (summary) { score += 10; add("thin-summary", "medium", "Expand the opening summary to 1-2 sentences (>= 80 chars): what, why, current status."); }
  else add("missing-summary", "high", "Add an opening summary paragraph (or > blockquote) so agents get the gist without reading everything.");
  if (headings.length >= 3) score += 14; else if (headings.length >= 1) score += 8;
  else add("no-headings", "high", "Add section headings (e.g. Context / Decision / Acceptance criteria) so agents can navigate and cite sections.");
  const skips = headings.some((h, i) => i > 0 && h.level > headings[i - 1].level + 1);
  if (headings.length && !skips) score += 6;
  else if (skips) add("heading-skip", "low", "Fix skipped heading levels (e.g. H2 -> H4); agents infer hierarchy from levels.");
  const age = daysOld(item.updatedAt, now);
  if (age === null) add("unknown-freshness", "low", "No last-updated date available; agents cannot judge staleness.");
  else if (age <= 30) score += 20; else if (age <= 90) score += 14; else if (age <= STALE_DAYS) score += 8;
  else add("stale", "high", `Not updated in ${age} days (> ${STALE_DAYS}). Review, update, or archive so agents do not act on stale context.`);
  if (body.length >= 800) score += 15; else if (body.length >= 300) score += 10; else if (body.length >= 100) score += 5;
  else add("too-short", "medium", "Body is under 100 chars; add context, constraints and links an agent would otherwise guess.");
  if ((item.labels || []).length >= 2) score += 15; else if ((item.labels || []).length === 1) score += 8;
  else add("no-labels", "low", "Add labels (component/topic/status) so agents can filter relevant context.");
  issues.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
  return { id: item.id || null, kind: item.kind || "page", title: item.title || "(untitled)", url: item.url || "",
    score: Math.max(0, Math.min(100, score)), summary: summary.slice(0, 280), ageDays: age,
    headingCount: headings.length, issues };
}
export function auditItems(items = [], now = Date.now()) {
  const results = items.map(i => auditItem(i, now)).sort((a, b) => a.score - b.score);
  const score = results.length ? Math.round(results.reduce((s, r) => s + r.score, 0) / results.length) : 0;
  const issues = results.flatMap(r => r.issues).sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
  const count = code => issues.filter(i => i.code === code).length;
  return { score, itemCount: results.length, results, issues,
    stats: { stale: count("stale"), missingSummary: count("missing-summary"),
      noHeadings: count("no-headings"), ready: results.filter(r => r.score >= 70).length } };
}
const mdLink = r => `- [${String(r.title).replace(/[\[\]]/g, "")}](${r.url || "#"})${r.summary ? `: ${r.summary.replace(/\s+/g, " ")}` : ""}`;
export function generateLlmsTxt({ name = "Workspace", description = "", items = [], now = Date.now() } = {}) {
  const audit = auditItems(items, now);
  const ready = audit.results.filter(r => r.score >= 50).sort((a, b) => b.score - a.score);
  const lines = [`# ${name}`, "", `> ${description || `Agent-ready context for ${name}. AgentReady score ${audit.score}/100 across ${audit.itemCount} items.`}`, "",
    "## Key pages and issues", "", ...(ready.length ? ready.map(mdLink) : ["- (none scored >= 50 yet — fix the issues below first)"]), "",
    "## Needs attention (stale or unstructured)", "",
    ...audit.results.filter(r => r.score < 50).slice(0, 20).map(r => `${mdLink(r)} (score ${r.score})`), ""];
  return lines.join("\n");
}
export function validateLlmsTxt(text = "") { // same contract as cognizant audit.js
  const t = String(text || "");
  if (!t.trim()) return { present: false, valid: false, urlCount: 0, problems: ["llms.txt is empty"] };
  const problems = [];
  if (/^\s*(<!doctype|<html)/i.test(t)) problems.push("returns HTML instead of Markdown/plain text");
  if (!/^#\s+\S/m.test(t)) problems.push("missing H1 title line starting with '# '");
  const urls = [...t.matchAll(/\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)].map(m => m[2]);
  if (!urls.length) problems.push("no Markdown links [title](https://...) found");
  return { present: true, valid: !problems.length, urlCount: urls.length, problems };
}
export function generateContextPack({ name = "Workspace", items = [], now = Date.now(), maxItems = 25 } = {}) {
  const audit = auditItems(items, now);
  const byId = new Map(items.map(i => [i.id, i]));
  const top = [...audit.results].sort((a, b) => b.score - a.score).slice(0, maxItems);
  const out = [`# Agent Context Pack — ${name}`, "",
    `Generated ${new Date(now).toISOString().slice(0, 10)} · AgentReady score **${audit.score}/100** · ${audit.itemCount} items · ${audit.stats.stale} stale · ${audit.stats.missingSummary} missing summaries`, "",
    "## How to use", "Ground answers in the excerpts below; prefer higher-scored, fresher items; flag anything marked stale instead of acting on it.", "",
    "## Items (best first)", ""];
  for (const r of top) {
    const src = byId.get(r.id) || {};
    out.push(`### ${r.title} (${r.kind}, score ${r.score}${r.ageDays !== null ? `, updated ${r.ageDays}d ago` : ""})`, r.url || "",
      r.summary ? `> ${r.summary}` : "> (no summary — see fixes)", "",
      String(src.bodyText || "").slice(0, 1200).trim(), "");
  }
  out.push("## Fix list (highest severity first)", "",
    ...(audit.issues.slice(0, 30).map(i => `- [${i.severity}] ${i.title}: ${i.fix}`) || []), "",
    "## llms.txt", "```markdown", generateLlmsTxt({ name, items, now }).trim(), "```", "");
  return { markdown: out.join("\n"), audit };
}
