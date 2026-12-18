# Web Gemini + Canvas + NotebookLM Workflows & Prompt Contracts

This reference provides detailed prompt contracts, combo workflows, and UI recovery notes for the `web-gemini` skill. Read this only when customizing prompts beyond the built-in presets in `scripts/web-brain.mjs` or troubleshooting an interaction.

---

## 1. Core Token-Saving Philosophy ("Web Brain, Local Hands")

1. **Zero-Token Context Forwarding**:
   - Do **not** read large source files, full `git diff` outputs, or multi-megabyte log files into your local LLM context just to paste them.
   - Pass file paths, `--repo` + `--diff`, or `--logs` directly to `scripts/pack-context.mjs` or `consultGemini()`. Node packs them locally on disk with line numbers and secret redaction, then uploads the `.txt` bundle to Web Gemini.
2. **Low-Frequency, High-Density Requests**:
   - Web Gemini operates in the user's real logged-in Chromium session (`ego-browser`). Treat it like a senior human architect: bundle all relevant files, diffs, and logs into **1–2 high-density consultations per task**, never an automated 50-call tight loop.
3. **Machine-Actionable Output Contracts**:
   - Always ask Web Gemini (`4 Neon` + `高 超级详尽`) to return **file paths, exact line ranges, concrete replacement snippets, and verification commands** so a lightweight local model can apply edits mechanically without re-deriving architecture.

---

## 2. Preset Prompt Contracts

### A. Code Review (`preset: "code-review"`)

Use before committing/opening a PR, after finishing a multi-file change, or when auditing unfamiliar code.

```text
请以资深主任工程师（Principal Engineer）标准对附件中的代码/Git Diff 进行严格 Code Review。
请重点检查：并发/异步竞态、边界条件与空值、错误处理与超时恢复、安全与敏感信息泄漏、状态一致性与回归风险。

输出格式要求（供本地轻量执行 Agent 直接照单修改，请务必精确到文件与行号）：
1. 【结论总览】：是否可合入（Pass / Needs Fixes）+ 最关键风险一句话总结。
2. 【问题清单】（按 P0 阻断 / P1 严重 / P2 建议 排序；无问题则写“无”）：
   - [级别] 文件路径 : 行号范围 — 问题根因简述
   - 修改指令：明确给出原代码片段（Target）与替换后代码片段（Replacement）
3. 【验证命令】：修改完成后在本地应运行的最小验证步骤或测试关注点。
```

### B. Bug Triage & Root-Cause Investigation (`preset: "bug-triage"`)

Use when tests fail, runtime logs show stack traces/timeouts, or a bug spans multiple modules.

```text
请结合附件中的报错日志摘要（Log Digest）、带行号源码及近期 Git Diff，排查该故障的根本原因。

输出格式要求（供本地轻量执行 Agent 直接执行修复）：
1. 【根因判断】（按可能性从高到低排前 1~3 名）：
   - 假设与证据链：引用具体日志行与源码 `文件路径:行号`
2. 【最小诊断命令】（仅当现有证据不足以 100% 锁定时给出 1~2 条本地验证命令；已锁定则写“无需额外诊断”）。
3. 【最小修复施工单】：
   - 逐文件列出 `文件路径`、`原片段（Target）`、`替换片段（Replacement）`（禁止省略号伪代码）
4. 【回归验证】：修复后如何验证问题彻底消除且无副作用。
```

### C. Architecture & Implementation Spec (`preset: "architect"`)

Use before writing complex features so a low-tier model only has to execute a finished blueprint.

```text
请基于附件中的现有代码结构与需求背景，完成技术方案设计与文件级施工单（Implementation Spec）。

输出格式要求：
1. 【方案对比与选型】：简述 2 个可行方案的关键取舍，明确给出推荐方案及理由。
2. 【文件级施工步骤】（按执行顺序编号，供本地轻量代码模型直接施工）：
   - 每一步写明：新增/修改的文件路径、核心数据结构或函数签名、关键实现逻辑与边界处理。
3. 【验收清单】：完成后用于自检的命令与边界用例。
```

### D. Canvas Standalone Artifact (`generateCanvas`)

Use when building standalone single-file HTML dashboards/tools, PowerShell/Python/Node scripts, SQL scripts, or parsers.

```text
请在 Canvas 中生成完整、可直接落盘运行的单文件成品（严禁使用 `// ...其余代码省略` 或占位符）。
在对话正文中仅用 3~5 行说明运行方式、依赖前提与参数用法即可，完整代码请全部放在 Canvas 编辑器内。
```

### E. NotebookLM Grounded Q&A & Combo Review

1. **Direct Grounded Lookup (`queryNotebook`)**:
   - Query an existing NotebookLM / Gemini Notebook (`notebook.google.com`) when you need exact protocol fields, RFC rules, hardware manuals, or historical architecture decisions stored in sources.
   - Ask specific questions and request source-grounded details (exact field names, constraints, edge cases).
2. **Indexing Project Docs (`addSourcesToNotebook`)**:
   - Pack or select `docs/*.md`, `README.md`, or PDF specs and add them to a dedicated project notebook once, avoiding repeated `docs/` directory scans in future sessions.
3. **Architecture-Compliance Code Review (`attachNotebook` in `consultGemini`)**:
   - In Gemini Web (`上传和工具 -> 更多上传选项 -> 笔记本`), attach the project's architecture notebook *together with* the local `git diff` bundle (`上传文件`) in `4 Neon (高)` mode to verify that new code matches the documented architecture.

---

## 3. Live-Verified UI Pitfalls & Recovery Notes (2026-12 UI)

- **`PageNavigationTimeoutError` on `goto()`**: Both `https://gemini.google.com/app` and `https://notebook.google.com/` keep background streams open and frequently hit the 15s `load` timeout even after `document.readyState === "interactive"`. Always wrap `page.goto()` in `try/catch` and wait on the prompt textbox selector (`loc=role:textbox[name*="为 Gemini 输入提示"]` or `css=textarea[placeholder="提问或创作内容"]`). Never call `page.goto()` a second time when navigation already committed.
- **Mode Picker `"高"` Ambiguity**: Under `打开模式选择器 -> 思考等级`, `"低 快速、高效"` contains the character `"高"` (`高效`), so `loc=role:menuitemradio[name*="高"]` throws an ambiguity error matching 2 elements! Always match `"超级详尽"` for High, `"深度适中"` for Medium, and `"快速、高效"` for Low. Also check `button[aria-label*="打开模式选择器"]` first—if its `aria-label` already contains `"Neon 高"`, skip opening the menu.
- **Mode Picker Hydrate Race (2026-12-18)**: The composer textbox can appear before `button[aria-label*="打开模式选择器"]` hydrates. `selectGeminiMode` must `waitForSelector` that button (≈20s) and throw a clear error if still missing; do not click immediately after the textbox is ready.
- **Nested Material Menus (`[role="menu"]`)**: Hovering `更多工具` or `更多上传选项` opens a nested child menu. Pressing `Escape` once closes only the child menu, leaving the parent menu open (so clicking `上传和工具` next toggles it closed!). Always press `Escape` in a loop until `document.querySelector('[role="menu"]') === null`.
- **File Upload Race Condition (`ProcessFile`)**: Uploading a file via `上传文件` sends data to `push.clients6.google.com/upload/` followed by `BardFrontendService/ProcessFile` (~4–6 seconds). Sending or toggling tools before `ProcessFile` completes can orphan a `pending-request`. Always wait until progress spinners vanish, `ProcessFile` finishes, and `button[aria-label="发送"]` is enabled.
- **Auth / CAPTCHA / Human Check**: If redirected to `accounts.google.com` or shown a verification challenge, immediately call `await task.handOff()`, stop, and ask the user to complete sign-in/verification in `ego-browser`. Never guess credentials or attempt to bypass challenges.
