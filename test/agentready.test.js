import { test } from "node:test";
import assert from "node:assert/strict";
import { auditItem, auditItems, generateLlmsTxt, generateContextPack, validateLlmsTxt,
  stripStorageFormat, extractHeadings, adfToText, adfHeadings } from "../src/lib/agentready.js";
const NOW = Date.parse("2026-12-12T00:00:00Z");
const good = { id: "1", kind: "page", title: "Login runbook and decision log", url: "https://x.atlassian.net/wiki/1",
  bodyText: "> Summary: how login works, why SSO was chosen, and the current rollout status for all teams.\n" + "detail ".repeat(150),
  headings: [{level:2,text:"Context"},{level:2,text:"Decision"},{level:3,text:"Rollout"}],
  updatedAt: "2026-12-01T00:00:00Z", labels: ["auth","runbook"] };
const bad = { id: "2", kind: "issue", title: "fix", url: "https://x.atlassian.net/browse/A-1", bodyText: "broken",
  headings: [], updatedAt: "2025-01-01T00:00:00Z", labels: [] };

test("good item scores >=90, no high issues", () => { const r = auditItem(good, NOW); assert.ok(r.score >= 90, r.score); assert.equal(r.issues.filter(i=>i.severity==="high").length, 0); });
test("bad item scores low with stale+summary+headings high issues", () => { const r = auditItem(bad, NOW); assert.ok(r.score < 20, r.score);
  for (const c of ["stale","missing-summary","no-headings"]) assert.ok(r.issues.some(i=>i.code===c), c); });
test("deterministic: same input, same score", () => assert.equal(auditItem(good,NOW).score, auditItem(good,NOW).score));
test("heading skip flagged, ordered headings not", () => {
  assert.ok(auditItem({...good,headings:[{level:2,text:"a"},{level:4,text:"b"}]},NOW).issues.some(i=>i.code==="heading-skip"));
  assert.ok(!auditItem(good,NOW).issues.some(i=>i.code==="heading-skip")); });
test("staleness boundary 180d", () => {
  assert.ok(!auditItem({...good,updatedAt:new Date(NOW-180*864e5).toISOString()},NOW).issues.some(i=>i.code==="stale"));
  assert.ok(auditItem({...good,updatedAt:new Date(NOW-181*864e5).toISOString()},NOW).issues.some(i=>i.code==="stale")); });
test("aggregate: mean score, stats, worst first", () => { const a = auditItems([good,bad],NOW);
  assert.equal(a.itemCount,2); assert.equal(a.results[0].id,"2"); assert.equal(a.stats.stale,1); assert.equal(a.stats.ready,1); });
test("empty audit is 0, not NaN", () => assert.equal(auditItems([],NOW).score, 0));
test("llms.txt generated is valid and lists ready items", () => { const t = generateLlmsTxt({name:"ENG space",items:[good,bad],now:NOW});
  assert.equal(validateLlmsTxt(t).valid, true); assert.match(t, /# ENG space/); assert.match(t, /Login runbook/); });
test("validateLlmsTxt rejects HTML / linkless", () => { assert.equal(validateLlmsTxt("<html>x</html>").valid,false);
  assert.equal(validateLlmsTxt("# T\nno links").valid,false); assert.equal(validateLlmsTxt("").present,false); });
test("context pack contains score, excerpt, fix list, llms.txt", () => { const {markdown,audit} = generateContextPack({name:"ENG",items:[good,bad],now:NOW});
  assert.match(markdown,/Agent Context Pack/); assert.match(markdown,/Fix list/); assert.match(markdown,/llms\.txt/); assert.ok(audit.score>0); });
test("storage format strip + headings", () => { const html="<h2>Context</h2><p>Hello &amp; welcome</p><h3>Next</h3>";
  assert.deepEqual(extractHeadings(html).map(h=>h.level),[2,3]); assert.match(stripStorageFormat(html),/Hello & welcome/); });
test("ADF text + headings", () => { const adf={type:"doc",content:[{type:"heading",attrs:{level:2},content:[{type:"text",text:"Acceptance criteria"}]},
  {type:"paragraph",content:[{type:"text",text:"User can log in."}]}]};
  assert.match(adfToText(adf),/Acceptance criteria/); assert.equal(adfHeadings(adf)[0].level,2); });
test("issues sorted high before low", () => { const a=auditItems([bad],NOW); const s=a.issues.map(i=>i.severity);
  assert.ok(s.indexOf("high") < s.lastIndexOf("low") || !s.includes("low")); });
