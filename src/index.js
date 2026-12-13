// Forge backend: resolvers (UI Kit) + Rovo action handlers.
// Read-only: Confluence/Jira fetches use api.asUser() (viewing-user permissions),
// audits with pure logic, writes nothing.
import Resolver from "@forge/resolver";
import api, { route } from "@forge/api";
import { auditItems, auditItem, generateContextPack, generateLlmsTxt,
  stripStorageFormat, extractHeadings, adfToText, adfHeadings } from "./lib/agentready.js";

async function confluenceItems(spaceKey, limit = 50, spaceId) {
  if (spaceId) {
    const res = await api.asUser().requestConfluence(
      route`/wiki/api/v2/pages?space-id=${spaceId}&limit=${limit}&body-format=storage&include-labels=true`);
    if (!res.ok) throw new Error(`Confluence pages failed: ${res.status} ${(await res.text()).slice(0,300)}`);
    const data = await res.json();
    const pages = data.results || [];
    await Promise.all(pages.map(async p => {
      try { const lr = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${p.id}/labels`);
        if (lr.ok) { const ld = await lr.json(); p._labels = (ld.results || []).map(l => l.name); } } catch {}
    }));
    return pages.map(p => {
      const html = p.body?.storage?.value || "";
      return { id: p.id, kind: "page", title: p.title, url: "",
        bodyText: stripStorageFormat(html), headings: extractHeadings(html),
        updatedAt: p.version?.createdAt || null, labels: p._labels || [] };
    });
  }
  const spaceFilter = spaceKey ? ` AND space.key = "${String(spaceKey).replace(/"/g, "")}"` : "";
  const cql = encodeURIComponent(`type = page${spaceFilter} ORDER BY lastmodified DESC`);
  const res = await api.asUser().requestConfluence(
    route`/wiki/rest/api/content/search?cql=${cql}&limit=${limit}&expand=body.storage,version,metadata.labels`);
  if (!res.ok) throw new Error(`Confluence search failed: ${res.status} ${(await res.text()).slice(0,300)}`);
  const data = await res.json();
  return (data.results || []).map(p => {
    const html = p.body?.storage?.value || "";
    return { id: p.id, kind: "page", title: p.title, url: "",
      bodyText: stripStorageFormat(html), headings: extractHeadings(html),
      updatedAt: p.version?.when || null,
      labels: (p.metadata?.labels?.results || []).map(l => l.name) };
  });
}
async function jiraItems(projectKey, limit = 50) {
  const jql = encodeURIComponent(`project = "${projectKey}" ORDER BY updated DESC`);
  const res = await api.asUser().requestJira(
    route`/rest/api/3/search/jql?jql=${jql}&maxResults=${limit}&fields=summary,description,updated,labels`);
  if (!res.ok) throw new Error(`Jira search failed: ${res.status}`);
  const data = await res.json();
  return (data.issues || []).map(i => ({ id: i.key, kind: "issue",
    title: i.fields?.summary || i.key, url: "",
    bodyText: adfToText(i.fields?.description), headings: adfHeadings(i.fields?.description),
    updatedAt: i.fields?.updated || null, labels: i.fields?.labels || [] }));
}
const packFor = async ({ spaceKey, projectKey, spaceId }) => {
  const items = (spaceKey || spaceId) ? await confluenceItems(spaceKey, 50, spaceId) : await jiraItems(projectKey);
  const name = spaceKey ? `Confluence space ${spaceKey}` : `Jira project ${projectKey}`;
  return { name, items, ...generateContextPack({ name, items }),
    llmsTxt: generateLlmsTxt({ name, items }) };
};

const resolver = new Resolver();
resolver.define("audit", async ({ payload, context }) => {
  const spaceKey = payload?.spaceKey || context?.extension?.space?.key;
  const { audit, llmsTxt, markdown } = await packFor({ spaceKey, spaceId: payload?.spaceId || context?.extension?.space?.id });
  return { score: audit.score, stats: audit.stats, results: audit.results.slice(0, 20),
    issues: audit.issues.slice(0, 20), llmsTxt, contextPack: markdown };
});
resolver.define("auditIssue", async ({ payload, context }) => {
  const key = payload?.issueKey || context?.extension?.issue?.key;
  if (!key) throw new Error("No issue key in context");
  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/${key}?fields=summary,description,updated,labels`);
  if (!res.ok) throw new Error(`Jira issue fetch failed: ${res.status}`);
  const i = await res.json();
  const item = { id: i.key, kind: "issue", title: i.fields?.summary || i.key, url: "",
    bodyText: adfToText(i.fields?.description), headings: adfHeadings(i.fields?.description),
    updatedAt: i.fields?.updated || null, labels: i.fields?.labels || [] };
  return auditItem(item);
});
export const handler = resolver.getDefinitions();

// Rovo action handlers: return plain JSON the agent narrates; scores are
// deterministic from lib/agentready.js, never LLM-invented.
export async function auditSpaceAction({ spaceKey }) {
  const items = await confluenceItems(spaceKey); const a = auditItems(items);
  return { spaceKey, score: a.score, stats: a.stats, worst: a.results.slice(0, 10), issues: a.issues.slice(0, 15) };
}
export async function auditProjectAction({ projectKey }) {
  const items = await jiraItems(projectKey); const a = auditItems(items);
  return { projectKey, score: a.score, stats: a.stats, worst: a.results.slice(0, 10), issues: a.issues.slice(0, 15) };
}
export async function generateContextPackAction({ spaceKey, projectKey }) {
  if (!spaceKey && !projectKey) return { error: "Provide spaceKey or projectKey." };
  const { audit, llmsTxt, markdown } = await packFor({ spaceKey, projectKey });
  return { score: audit.score, llmsTxt, contextPack: markdown };
}
