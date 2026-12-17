---
name: web-gemini
description: >-
  Offloads heavy reasoning, large file/diff analysis, Code Review, Bug Troubleshooting, Architecture Specs, standalone script/HTML prototyping (Canvas), and large-doc Q&A (NotebookLM) to the user's logged-in Web Gemini Pro (`4 Neon` High Thinking) and NotebookLM via `ego-browser`, saving local agent tokens while giving lightweight local models top-tier intelligence. Activate when the user invokes `/web-gemini` or `/web-gemeni`, asks to consult Web Gemini / Canvas / NotebookLM, wants to forward local files/diffs/logs to Gemini in `ego-browser`, or wants to save agent quota on complex reviews, debugging, specs, or doc lookups.
---

# web-gemini ("Web Brain, Local Hands")

Use the user's logged-in **Google Gemini Pro (`4 Neon` + `高 超级详尽`)**, **Canvas**, and **NotebookLM** inside `ego-browser` as an external senior architect, reviewer, and doc knowledge base—then execute the returned plan locally with minimal token burn.

## Golden Rules for Saving Tokens & Staying Safe

1. **Zero-Token Context Forwarding**: Do **NOT** read huge source files, multi-thousand-line `git diff`s, or large log files into your own LLM context just to inspect them. Pass their paths directly to `consultGemini({ files, logs, gitRepo })` (or [pack-context.mjs](./scripts/pack-context.mjs)): Node bundles them on disk with line numbers, error-log windows, and automatic secret redaction (`[REDACTED_SECRET]`), then uploads the bundle straight to Web Gemini.
2. **Low-Frequency, High-Density**: Treat Web Gemini like a human Principal Engineer—pack all relevant files/diffs/logs into **1–2 consolidated consultations per task**. Never use it in a high-frequency polling loop or extract cookies for API reverse-proxying.
3. **PowerShell `.mjs` Round Rule**: Always write each round as a UTF-8 `.mjs` file under `C:/Users/jhst/ego/<goal>-<YYYYMMDD-HHMM>/round-01.mjs` using your file-write tool, and invoke via:
   ```powershell
   ego-browser nodejs -e "await import('file:///C:/Users/jhst/ego/<goal>-<YYYYMMDD-HHMM>/round-01.mjs')"
   ```
4. **Always Finish the TaskSpace**: Once the goal is done, run a short finishing round (`round-02.mjs`) calling `finishBrainSpace()` (`keep: []` by default, or `keep: ["p1"]` only when the user asked to view the page/Canvas in browser). If `[HANDOFF_REQUIRED]` is thrown (login/CAPTCHA), stop immediately and ask the user to complete verification in `ego-browser`.

---

## Core Workflows (Copy-Paste Templates)

All browser drivers live in [web-brain.mjs](./scripts/web-brain.mjs) (`file:///C:/Users/jhst/.orca/bots/local-manage/skills/web-gemini/scripts/web-brain.mjs`).

### 1. Code Review (Local Files + Git Diff → Actionable Fix List)

Forwards `git status` + `git diff` + specified files (with line numbers) to Gemini `4 Neon (高)`, returning `P0/P1/P2` issues with exact `file:line` and `Target -> Replacement` code blocks.

```js
// C:/Users/jhst/ego/review-20261217-1200/round-01.mjs
import { consultGemini } from "file:///C:/Users/jhst/.orca/bots/local-manage/skills/web-gemini/scripts/web-brain.mjs";

const res = await consultGemini({
  spaceName: "gemini-review",
  preset: "code-review",
  gitRepo: "C:/path/to/repo",          // optional: auto-packs git status & git diff
  diffMode: "working",                 // "working" | "staged" | "HEAD~1" | "main...HEAD"
  files: ["C:/path/to/repo/src/core.ts"], // optional: extra files or directories
  attachNotebook: "",                  // optional: NotebookLM title to cross-check architecture!
  prompt: "重点检查异步超时重连与资源释放是否存在泄漏。",
  outFile: "C:/Users/jhst/ego/review-20261217-1200/review.md",
});
console.log(JSON.stringify(res, null, 2));
```

Then read `review.md` locally, finish the space (see **Finishing Round** below), apply the `Target -> Replacement` edits, and run the suggested verification command.

---

### 2. Bug Troubleshooting (Error Logs + Stack Trace + Source → Minimal Fix)

Extracts error windows (`ERROR/Exception/Traceback/panic` +/- context) + tail lines from huge logs plus line-numbered source files, without loading the raw log into your context.

```js
// C:/Users/jhst/ego/bug-20261217-1205/round-01.mjs
import { consultGemini } from "file:///C:/Users/jhst/.orca/bots/local-manage/skills/web-gemini/scripts/web-brain.mjs";

const res = await consultGemini({
  spaceName: "gemini-bug",
  preset: "bug-triage",
  logs: ["C:/path/to/app.log"],
  tailLines: 300,
  files: ["C:/path/to/src/client.ts", "C:/path/to/src/retry.ts"],
  gitRepo: "C:/path/to/repo",          // optional: include recent changes
  prompt: "偶发连接断开后无法自动恢复，请定位根因并给出最小修复代码。",
  outFile: "C:/Users/jhst/ego/bug-20261217-1205/triage.md",
});
console.log(JSON.stringify(res, null, 2));
```

---

### 3. Architecture Spec & Raw File Forwarding

Forwards local files (or binary/PDF attachments via `rawAttachments`) to design a feature before coding, producing a step-by-step **Implementation Spec** for the local model to execute.

```js
// C:/Users/jhst/ego/spec-20261217-1210/round-01.mjs
import { consultGemini } from "file:///C:/Users/jhst/.orca/bots/local-manage/skills/web-gemini/scripts/web-brain.mjs";

const res = await consultGemini({
  spaceName: "gemini-spec",
  preset: "architect",                 // or "custom" for free-form Q&A
  files: ["C:/path/to/src"],
  rawAttachments: [],                  // e.g. ["C:/path/to/diagram.pdf"] for PDFs/images
  prompt: "设计离线缓存与增量同步模块，输出文件级施工步骤。",
  outFile: "C:/Users/jhst/ego/spec-20261217-1210/spec.md",
});
console.log(JSON.stringify(res, null, 2));
```

---

### 4. Canvas Standalone Script / HTML UI Generation

Enables Gemini **Canvas**, generates a complete standalone file (PowerShell/Python/Node tool, single-file HTML dashboard, SQL script), and clicks Canvas's native **`下载`** button to save the exact full file to `saveCodeTo` (zero virtual-scroll truncation, zero agent generation tokens).

```js
// C:/Users/jhst/ego/canvas-20261217-1215/round-01.mjs
import { generateCanvas } from "file:///C:/Users/jhst/.orca/bots/local-manage/skills/web-gemini/scripts/web-brain.mjs";

const res = await generateCanvas({
  spaceName: "gemini-canvas",
  files: ["C:/path/to/sample-data.json"], // optional reference input
  prompt: "生成一个单文件暗色主题 HTML 可视化仪表盘，支持按状态筛选和关键字搜索示例数据。",
  saveCodeTo: "C:/path/to/output/dashboard.html",
  outFile: "C:/Users/jhst/ego/canvas-20261217-1215/notes.md",
});
console.log(JSON.stringify(res, null, 2));
```

---

### 5. NotebookLM Grounded Doc Lookup & Source Indexing

Use **NotebookLM (`notebook.google.com`)** for bulky documentation, RFCs, protocol specs, and multi-doc research notebooks so local agents never re-scan entire `docs/` folders.

#### A. List & Query an Existing Notebook
```js
// C:/Users/jhst/ego/nlm-20261217-1220/round-01.mjs
import { listNotebooks, queryNotebook } from "file:///C:/Users/jhst/.orca/bots/local-manage/skills/web-gemini/scripts/web-brain.mjs";

// Optional: inspect available notebooks first
const notebooks = await listNotebooks({ spaceName: "nlm-query" });
console.log("Notebooks:", notebooks.map((n) => `${n.title} (${n.url})`));

const res = await queryNotebook({
  spaceName: "nlm-query",
  notebook: "OTA 升级架构", // partial title match or full https://notebook.google.com/notebook/... URL
  question: "OTA 升级失败回滚的状态机转换条件与校验字段有哪些？请列出具体约束。",
  outFile: "C:/Users/jhst/ego/nlm-20261217-1220/answer.md",
});
console.log(JSON.stringify(res, null, 2));
```

#### B. Upload Local Docs into a Notebook (`addSourcesToNotebook`)
Only run when the user asks to archive/index docs into a new or existing NotebookLM notebook:
```js
import { addSourcesToNotebook } from "file:///C:/Users/jhst/.orca/bots/local-manage/skills/web-gemini/scripts/web-brain.mjs";

const res = await addSourcesToNotebook({
  spaceName: "nlm-upload",
  createNew: true, // or false + notebook: "Existing Title"
  files: ["C:/path/to/docs/protocol.md", "C:/path/to/docs/manual.pdf"],
});
console.log(JSON.stringify(res, null, 2));
```

#### C. Combo Move: Attach a NotebookLM Notebook + Local Code inside Gemini `4 Neon (高)`
Pass `attachNotebook: "<笔记本标题关键词>"` alongside `files` / `gitRepo` in `consultGemini()` (Workflow 1–3). Gemini attaches your NotebookLM knowledge base via `更多上传选项 -> 笔记本` and reviews or debugs your local code directly against those docs!

---

## Mandatory Finishing Round (Close TaskSpace)

After verifying `outFile` / `saveCodeTo`, run a separate finishing round:

```js
// C:/Users/jhst/ego/<goal>-<YYYYMMDD-HHMM>/round-02.mjs
import { finishBrainSpace } from "file:///C:/Users/jhst/.orca/bots/local-manage/skills/web-gemini/scripts/web-brain.mjs";

// Default keep: [] closes agent tabs cleanly. Pass keep: ["p1"] ONLY if user asked to leave the page open.
console.log(await finishBrainSpace("gemini-review", { keep: [] }));
```

---

## Standalone Local Context Bundler (Optional Manual Preparation)

To pre-build or inspect a context bundle from PowerShell before uploading (0 LLM tokens, <0.2s):

```powershell
node 'C:\Users\jhst\.orca\bots\local-manage\skills\web-gemini\scripts\pack-context.mjs' `
  --repo 'C:\path\to\repo' --diff working `
  --files 'C:\path\to\repo\src\index.ts' `
  --logs 'C:\path\to\app.log' --tail 250 `
  --out "$env:TEMP\web-gemini\manual-bundle.txt"
```

## References

- [Workflows, Prompt Contracts & 2026-12 UI Recovery Notes](./references/workflows-and-prompts.md) — read when customizing prompt contracts or troubleshooting selector/menu/upload behavior.
