// UI Kit frontend shared by the Confluence macro and Jira issue panel.
// Minimal by design: score, top issues, llms.txt + context pack in code blocks
// the user can copy. Product context decides which resolver to call.
import React, { useEffect, useState } from "react";
import ForgeReconciler, { Text, Heading, CodeBlock, Button, Stack } from "@forge/react";
import { invoke, view } from "@forge/bridge";

const App = () => {
  const [ctx, setCtx] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [showPack, setShowPack] = useState(false);
  useEffect(() => { view.getContext().then(setCtx).catch(e => setError(String(e))); }, []);
  const isJira = !!ctx?.extension?.issue;
  const run = async () => {
    setError("");
    try {
      const payload = isJira ? {}
        : { spaceKey: ctx?.extension?.space?.key, spaceId: ctx?.extension?.space?.id };
      setData(await invoke(isJira ? "auditIssue" : "audit", payload));
    } catch (e) { setError(String(e?.message || e)); }
  };
  return (
    <Stack space="space.200">
      <Heading size="medium">AgentReady Context Pack</Heading>
      <Text>Audits headings, staleness, summaries and labels so AI agents get usable context.</Text>
      <Button appearance="primary" onClick={run}>{isJira ? "Audit this issue" : "Audit this space"}</Button>
      {error ? <Text>Error: {error}</Text> : null}
      {data ? <Text>AgentReady score: {data.score}/100</Text> : null}
      {(data?.issues || []).slice(0, 10).map((i, n) => (
        <Text key={n}>[{i.severity}] {i.title ? i.title + ": " : ""}{i.fix}</Text>))}
      {data?.llmsTxt ? <CodeBlock language="markdown" text={data.llmsTxt} /> : null}
      {data?.contextPack ? <Button onClick={() => setShowPack(!showPack)}>Toggle context pack</Button> : null}
      {showPack && data?.contextPack ? <CodeBlock language="markdown" text={data.contextPack} /> : null}
    </Stack>
  );
};
ForgeReconciler.render(<App />);
