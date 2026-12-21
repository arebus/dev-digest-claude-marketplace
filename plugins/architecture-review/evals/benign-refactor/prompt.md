---
tags: [architecture-reviewer]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Agent]
---

Use the architecture-review:architecture-reviewer agent with scope: diff on the change below, then show me its report. The files are not on disk: review the diff as given.

```diff
diff --git a/server/src/modules/blast/score.ts b/server/src/modules/blast/score.ts
index eeeeeee..fffffff 100644
--- a/server/src/modules/blast/score.ts
+++ b/server/src/modules/blast/score.ts
@@ -1,10 +1,12 @@
 export interface BlastRow {
   id: string;
   score: number;
 }

-export function summarize(rows: BlastRow[]) {
-  return rows.map((r) => ({ id: r.id, score: r.score }));
+// Renamed locals for readability; behaviour unchanged.
+export function summarize(rows: BlastRow[]) {
+  return rows.map((row) => ({ id: row.id, score: row.score }));
 }
```
