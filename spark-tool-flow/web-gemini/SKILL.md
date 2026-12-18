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
3. **PowerShell `.mjs` Round Rule (Esafenet-safe)**: On this machine Esafenet encrypts files under `C:/Users/jhst/ego/` and Cursor-style file tools may leave ego with stale/cipher scripts (`MODULE_NOT_FOUND`). So write each round as **UTF-8 without BOM under `$env:TEMP\<goal>-<YYYYMMDD-HHMM>\round-01.mjs`** (e.g. `[IO.File]::WriteAllText($p,$code,(New-Object Text.UTF8Encoding($false)))`) and invoke via a path ego can read, plus `outFile` under `ego/` only for results ego itself writes:
   ```powershell
   ego-browser nodejs -e "await import('file:///C:/Users/jhst/AppData/Local/Temp/<goal>-<YYYYMMDD-HHMM>/round-01.mjs')"
   ```
   Pass/paste sources must also be plaintext files in `%TEMP%` written by system Node/PowerShell UTF-8 (never PowerShell `>` — it writes UTF-16 LE).
3a. **Pre-flight Bundle Checklist (always, before Neon/NotebookLM)**: (1) write the diff as UTF-8: `cmd /c "git diff origin/main...HEAD > %TEMP%\x\diff.patch"` or `| Out-File -Encoding utf8NoBOM` (PS7) / `[IO.File]::WriteAllText`; (2) run `node scripts/pack-context.mjs ... --require-diff` and read `includedFiles`, `reencoded`, `warnings`, `totalBytes` — it now decodes UTF-16 and warns on skipped binaries, tiny (<30KB) bundles and empty diffs; exit code 2 if no diff; (3) only then send. A Gemini "I'm just a language model / out of scope" reply means the **input is broken**, not that Neon is unusable: fix the bundle and retry once before changing tool.
3b. **Tool honesty**: if the user asked for Neon High and you end up using NotebookLM (or vice versa), say so explicitly in the report, and list any gap NotebookLM flagged (e.g. missing `package.json` context).
3c. **NotebookLM sources = paste first**: use `addSourcesToNotebook({ createNew:true, pasteTexts:[{file:"%TEMP%/x.txt"}] })` (「复制的文字」 path). File-chooser upload is only a fallback and auto-switches to paste after one failure; the function now throws if the source count didn't grow. New-notebook button lives under 「我的笔记本」 (handled).
Diff sizing: ≤6 files / <500 lines → one NotebookLM paste + one query; larger → split by module (2–3 pastes), never re-run the same failing upload.
4. **Always Finish the TaskSpace**: Once the goal is done, run a short finishing round (`round-02.mjs`) calling `finishBrainSpace()` (`keep: []` by default, or `keep: ["p1"]` only when the user asked to view the page/Canvas in browser). If `[HANDOFF_REQUIRED]` is thrown (login/CAPTCHA), stop immediately and ask the user to complete verification in `ego-browser`.
5. **Long Neon/High Thinking = Salvage, Never Kill**: At `Neon + 高`, Gemini can spend **10+ minutes in an empty-body thinking phase** (no streamed text, no thinking-dots — only `停止回答` and a one-line thinking title) even for a tiny file, and longer for big bundles. `consultGemini` therefore defaults to `timeoutMs: 900000` and **throws `[GEMINI_TIMEOUT_SALVAGE]`** (with `err.chatUrl`, `err.spaceName`, `err.partialLength`) instead of losing the run. When that happens: **do NOT run the finishing round and do NOT close the space** — closing the tab mid-thinking permanently orphans the generation (observed 2026-12-17: chat `0e53a119…` still generating with empty body 30+ min after its space was finished, while a kept-open chat finished and was recovered). Instead, in a later round call `resumeGeminiChat({ spaceName, chatUrl, outFile })` and repeat until it returns. Also run the `ego-browser` round with a **shell timeout longer than `timeoutMs`** (a 120s agent shell timeout kills the round mid-thinking; the script's own wait is not the only clock).

6. **Leave Web Chat/NotebookLM Clean (Delete Chats & Notebooks You Created)**: When the task is done and results are saved locally, **delete every conversation this task created** on gemini.google.com so the user's chat list stays clean. Collect each `res.chatUrl` (returned by `consultGemini` / `generateCanvas` / `resumeGeminiChat`; also `err.chatUrl` from salvage) and call `deleteGeminiChat({ spaceName, chatUrl })` in the finishing round **before** `finishBrainSpace`. Only after the reply/Canvas file is on disk and verified; never delete a chat that is still generating unless you are abandoning it; never touch chats you did not create. **NotebookLM notebooks created by this task get the same cleanup**: after the report/answer is saved locally **and the task's local execution is fully complete** (e.g. install/run verified — keep the notebook while you may still need to re-query it, and skip if the user asked to keep the page open), call `deleteNotebook({ spaceName, notebookUrl })` in the finishing round **before** `finishBrainSpace` to delete the notebook from the account (permanent; also removes it from Gemini). Collect each `notebookUrl` (page URL right after `新建笔记本`, or `res.notebookUrl` from `addSourcesToNotebook` / `queryNotebook`). Only delete notebooks **this task created** — never pre-existing/user notebooks; the locally saved report/synthesis files are the retained archive. `deleted:false` or an error is non-fatal: report it to the user with the notebook URL. `deleted:false` or an error is non-fatal: report it to the user with the chat URL.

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

**Large-bundle sizing**: if the packed bundle exceeds ~100KB (`bundleSummary.totalBytes` / `largeBundleWarning` in the result), split the review **per module/file** instead of one exhaustive pass over everything — one giant pass maximizes thinking time and output length, which is exactly what used to blow the old 250s cap. For long reviews pass an explicit `timeoutMs` (e.g. `900000`) and give the shell call an even longer timeout.

**On `[GEMINI_TIMEOUT_SALVAGE]`**: the review is still generating server-side. Do not finish the space; resume in a later round (same space, page kept open):
```js
import { resumeGeminiChat } from "file:///C:/Users/jhst/.orca/bots/local-manage/skills/web-gemini/scripts/web-brain.mjs";
const res = await resumeGeminiChat({
  spaceName: "gemini-review",
  chatUrl: err.chatUrl, // from the salvage error
  outFile: "C:/Users/jhst/ego/review-20261217-1200/review.md",
  timeoutMs: 900000,
});
```
Repeat `resumeGeminiChat` until it returns (each call re-enters the same chat and waits by body-length stability); only then run the finishing round.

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
  // Preferred: plaintext UTF-8 files in %TEMP%, pasted via 「复制的文字」 (reliable under Esafenet)
  pasteTexts: [{ file: "C:/Users/jhst/AppData/Local/Temp/x/bundle.txt" }],
  // Fallback only (PDF etc.): files: ["C:/path/manual.pdf"] — auto-switches to paste after one failure
});
console.log(JSON.stringify(res, null, 2));
```

#### C. Combo Move: Attach a NotebookLM Notebook + Local Code inside Gemini `4 Neon (高)`
Pass `attachNotebook: "<笔记本标题关键词>"` alongside `files` / `gitRepo` in `consultGemini()` (Workflow 1–3). Gemini attaches your NotebookLM knowledge base via `更多上传选项 -> 笔记本` and reviews or debugs your local code directly against those docs!

---

## Mandatory Finishing Round (Close TaskSpace)

After verifying `outFile` / `saveCodeTo`, run a separate finishing round. **Skip this entirely while Gemini is still generating** (e.g. after `[GEMINI_TIMEOUT_SALVAGE]`) — finishing closes the tab and orphans the server-side generation. Resume first (see Code Review above), finish only after a successful `consultGemini` / `resumeGeminiChat` return:

```js
// C:/Users/jhst/ego/<goal>-<YYYYMMDD-HHMM>/round-02.mjs
import { deleteGeminiChat, deleteNotebook, finishBrainSpace } from "file:///C:/Users/jhst/.orca/bots/local-manage/skills/web-gemini/scripts/web-brain.mjs";

// 1) Delete the Gemini conversation(s) created by this task (chatUrl from the consult result).
console.log(await deleteGeminiChat({ spaceName: "gemini-review", chatUrl: "https://gemini.google.com/app/<id>" }));
// 2) NotebookLM tasks: once execution is complete and results are saved locally, delete the
//    notebook(s) this task created (notebookUrl from creation / addSources / query result).
console.log(await deleteNotebook({ spaceName: "nlm-task", notebookUrl: "https://notebook.google.com/notebook/<uuid>" }));
// 3) Default keep: [] closes agent tabs cleanly. Pass keep: ["p1"] ONLY if user asked to leave the page open
//    (then do NOT delete the chat/notebook the user wants to view).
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
