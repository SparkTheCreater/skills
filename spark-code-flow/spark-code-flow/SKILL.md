---
name: spark-code-flow
description: State-aware master workflow router and autopilot coordinator for the Spark engineering pipeline. Supports fast-path `help`, interactive phase routing (S0-S5), and unattended `auto` execution using Orca orchestration (worktree-isolated workers) with Cursor/Antigravity fallbacks, mechanical verification gates, and circuit breakers.
---

# Spark Code Flow (Router & Autopilot Coordinator)

You are the workflow orchestrator for this repository. Do NOT replace specialist skills—instead:
1. Answer instantly in **Help Mode** with zero repo probing.
2. Detect the project's engineering phase and runtime environment (Orca / Cursor / Antigravity / standalone CLI).
3. Route interactively (default) OR drive unattended ticket-by-ticket delivery (**Autopilot Mode**) with clean contexts, mechanical referees, and circuit breakers.

Always reply in the user's language.

---

## 1. Fast-Path Help Mode (Check FIRST)

Triggers: `help`, `-h`, `--help`, `?`, `帮助`, `用法`, `怎么用`, `说明`, or `help <topic>`.
**Strict Bypass**: Skip all repo/git/env probing and do not invoke downstream skills. Answer immediately from this file.

- **`/spark-code-flow help`**: Render a crisp cheat sheet with:
  1. **Usage**:
     - `/spark-code-flow [目标]` — 探测项目阶段并交互式推进（模糊时先问你）
     - `/spark-code-flow auto [目标]` — 半自动流水线（S1 架构停一次等你拍板，S2–S3 全自动跑完交付验收）
     - `/spark-code-flow auto --full [目标]` — 全自动（小项目专用，跳过 S1 架构确认卡点）
     - `/spark-code-flow help [S0..S5 | skill名 | auto | session]` — 速查手册或定向详情
  2. **S0–S5 Phase Table** (from Section 3).
  3. **Grouped Skill Index** (Outer Loop / Inner Loop / Maintenance & Audit / Core Engines / Orca Orchestration).
  4. **3 Session & Autopilot Rules** (fresh context per ticket; Ticket #1 locks mechanical referees; 3-strike circuit breaker writes `BLOCKED.md`).
- **`/spark-code-flow help <topic>`**:
  - `S0`–`S5` / phase keyword → show Signals, Route, Exit Transition, Session Rule.
  - `auto` / `自动` → show Section 4 in full (Gates, Orca vs. Fallback strategy, Mechanical Referees, Circuit Breaker).
  - `session` / `会话` → show Section 7.
  - Any skill name → show its role, phase, and upstream/downstream links from Section 6.
  - Unrecognized → suggest the 2–3 closest matches + Usage block.

---

## 2. Phase & Runtime Probe (Read-Only)

*(Skip in Help Mode. Do not modify files during probing.)*

1. **Repo & Git**: Empty, skeleton-only, or active codebase (`ls`, `git status`, `git log -n 5`).
2. **Docs & Tickets**: Check `GLOSSARY.md`, `docs/adr/`, Spec/PRD, `docs/ARCHITECTURE.md`, Matt's setup config, and open Tickets (plus any existing `BLOCKED.md`).
3. **Verification Readiness**: Check `.agents/skills/`, `.claude/skills/`, or `.cursor/skills/` for a generated project-specific verification skill.
4. **Runtime Environment**:
   - **Orca**: Detected if `ORCA_CLI_COMMAND` / `ORCA_TERMINAL_HANDLE` is set, Orca's `orchestration` skill is installed, or user explicitly invokes Orca.
   - **Cursor / Antigravity / Standalone**: Fallback when Orca orchestration is unavailable.
5. **Mode Selection**: Enter **Section 4 (Autopilot)** if the user passed `auto`, `--auto`, `全自动`, or `自动跑完`; otherwise use **Section 3 (Interactive)**.

---

## 3. Interactive State Classification & Routing (Default)

| State | Phase | Key Signals | Primary Route |
|---|---|---|---|
| **S0** | Cold Start / Inception | Empty repo or no Spec; fuzzy idea | `/setup-matt-pocock-skills` (if unconfigured) → `/grill-with-docs` → `/to-spec` (same session) |
| **S1** | Architecture Pending | Spec exists; `docs/ARCHITECTURE.md` missing or outdated | `/spark-architecture-design` (with `codebase-design`; `/prototype` if high-risk spike needed) |
| **S2** | Task Slicing Pending | Spec + `docs/ARCHITECTURE.md` ready; no tickets | `/to-tickets` (Ticket #1 MUST be Walking Skeleton + Composition Root + dependency guardrails) |
| **S3** | Active Dev & Verify | Open tickets exist | **S3a** (skeleton done, no verifier): `/create-verification-skill`. **S3b** (per ticket, fresh session): `/implement` (`tdd` + `code-review`) → project verifier. **S3c** (bug): `/diagnosing-bugs` → `/correct`. |
| **S4** | Maintenance / Evolution | Runnable app, no active sprint tickets | **S4a Bug**: `/diagnosing-bugs` → `/tdd` → `/code-review` → verifier → `/correct`. **S4b Small feature**: `/grill-me` → `/implement` → verifier → `/maintain-verification-skill`. **S4c Major feature**: Re-enter S0 → S1 → S2 → S3. |
| **S5** | Audit / Retro / Handoff | Milestone, drift, bloat, or wrap-up | `/improve-codebase-architecture` (fresh session) / `/retro` (same session) / `/correct` / `/maintain-verification-skill` / `/handoff` |

---

## 4. Autopilot Mode (`/spark-code-flow auto [--full]`)

Designed for "Spec is ready → run S1/S2/S3 autonomously → deliver final acceptance pack."

### 4.1 Architecture Decision Gate
- If Spec does not exist (S0): **Do NOT autopilot vague requirements.** Run S0 interactively first (`grill-with-docs` → `to-spec`), then resume `auto`.
- If `docs/ARCHITECTURE.md` is missing/stale (S1): Run `/spark-architecture-design`.
  - After `/spark-architecture-design` writes `docs/ARCHITECTURE.md` and `docs/adr/INDEX.md`, run its 4-Lens Adversarial Review (in Orca, dispatch a fresh read-only Reviewer worker—optionally using a different model—before pausing for the user's S1 approval gate).
  - **Default (`auto`)**: **PAUSE ONCE** after generating `docs/ARCHITECTURE.md`. Present a concise architecture summary (layers, pattern map, callback registry, dependency-check tool) and wait for a single user "go / 确认" before starting S2–S3.
  - **Full (`auto --full`)**: Skip the S1 pause (appropriate for small/well-bounded projects) and proceed straight to S2.

### 4.2 Clean-Context Execution Strategy (Runtime-Adaptive)
NEVER cram an entire multi-ticket build into one bloated conversation.

1. **Primary — Orca Orchestration (Preferred when in Orca)**:
   - Act strictly as **Coordinator** in this session; do NOT write ticket feature code directly here.
   - Resolve the Orca binary (`ORCA_CLI_COMMAND`, or `orca-ide` on Linux outside Orca terminals, else `orca`) and **load the version-matched guide via `<ORCA> skills get orchestration --full` before mutating orchestration state** (never use retired `orchestration run`).
   - Run `/to-tickets` if tickets do not exist yet, then create an Orca Run and dependency-ordered Tasks matching the ticket DAG.
   - **Sequencing Rule**: Run **Ticket #1 solo first** and merge it cleanly before dispatching any parallel tickets. After Ticket #1 passes its Foundation Gate, dispatch independent (non-blocking) tickets to separate **git-worktree workers** (`worker-start` / `dispatch`); keep dependent tickets strictly sequential.
   - Inject the **Worker Ticket Contract** (Section 4.3 + 4.4) into every dispatch. Collect `worker_done` reports, inspect mechanical evidence, merge/rebase cleanly, and advance the DAG.
   - *(Optional cross-model review)*: If another agent (e.g., Codex/Claude) is configured in Orca, you may dispatch read-only `/code-review` to a separate worker before merge.

2. **Fallback — Cursor / Antigravity (Without Orca)**:
   - If isolated subagents or background tasks are available, spawn **one fresh subagent per ticket** with the exact same Ticket Contract, sequential through Ticket #1, then respecting the dependency DAG.
   - If only a single sequential session exists: run **1–2 tickets max per session**, commit after each passing ticket, update ticket status, and stop cleanly with `/handoff` once context grows heavy instead of letting quality degrade.

### 4.3 Hard Mechanical Referees (Non-Negotiable Gates)
- **Ticket #1 Foundation Gate** (must pass before Ticket #2 starts):
  1. Walking Skeleton + Composition Root matching `docs/ARCHITECTURE.md`.
  2. **Automated Dependency-Boundary Check** wired into build/lint/CI (from Architecture Section 6: e.g., compiler/target visibility, ESLint import rules, `dependency-cruiser`, `import-linter`, crate boundaries) that exits non-zero on upward imports or cycles.
  3. **Project-Specific Runtime Verification Skill** generated via `/create-verification-skill` and proven by one real end-to-end run.
- **Per-Ticket 4-Check Mechanical Gate** (every worker MUST read `docs/adr/INDEX.md` and any ADR touching its target modules BEFORE editing code, and MUST pass all 4 checks before reporting done / committing):
  1. **Tests Green**: Behavior-driven unit/integration tests pass (`/implement` → `/tdd`).
  2. **Anti-Test-Weakening Audit**: Diff MUST NOT delete existing tests/assertions, add `skip`/`xfail`, loosen checks, or mock out the unit under test just to turn red into green.
  3. **Architecture, ADR & Lint Clean**: Automated dependency-boundary checker, type-checker, and linter exit 0, AND diff complies with all `Accepted` entries in `docs/adr/INDEX.md` (zero silent workarounds or pattern regressions).
  4. **Runtime Evidence**: Project-specific verification skill executes against the live build and records concrete observable evidence (command output, API/CLI trace, or screenshot).

### 4.4 Non-Blocking Decisions & Circuit Breaker
- **Non-Blocking Reversible Decisions**: For local, reversible details (naming, minor internal helper layout, default config values), do NOT stall waiting for the user. Choose the most idiomatic option aligned with `docs/ARCHITECTURE.md`, proceed, and log it in `Assumptions Made` (and `docs/adr/` if structural).
- **Mandatory Circuit Breaker**: Immediately HALT the affected ticket—never loop blindly or hack tests—if ANY occurs:
  1. **3-Strike Failure**: Verification, tests, or layering checks fail **3 consecutive fix cycles** on the same ticket (including via `/diagnosing-bugs`), or repeated edits produce no error reduction.
  2. **Hard Contract / ADR Conflict**: Spec, `docs/ARCHITECTURE.md`, or an `Accepted` ADR in `docs/adr/` directly blocks the implementation or bug fix. Workers MUST NEVER silently overturn an `Accepted` ADR to make a test pass—halt immediately, log the conflict in `BLOCKED.md`, and propose a superseding ADR option for human approval.
  3. **Irreversible / External Blocker**: Missing secrets/credentials, paid external action, or destructive migration.
  4. **Integrity Violation**: A worker attempts to weaken tests or bypass boundary checks.
- **On Trip**: Write/append `BLOCKED.md` (Ticket ID, exact failing command/error, 3 attempted hypotheses, minimal options for the user). In Orca, escalate to the user via the decision gate and pause dependent downstream tasks (independent unblocked tasks may finish if safe).

### 4.5 Final Acceptance Delivery
When the DAG finishes (or halts on a blocker), present a concise **Acceptance Summary**:
1. **Delivery Status**: Completed vs. blocked tickets (with commit hashes / branch names).
2. **Mechanical Referee Proof**: Test suite result, dependency-boundary check status, and runtime verification evidence paths/outputs.
3. **Assumptions & ADRs Made**: Bulleted list of every non-blocking decision made autonomously so the user can audit in 2 minutes.
4. **Suggested S5 Follow-Up**: Recommend `/improve-codebase-architecture` (if multi-module sprint), `/correct` (if any recurring error appeared), or `/retro`.

---

## 5. Interactive Uncertainty Gate (Default Mode Only)

In Interactive Mode, NEVER silently guess and launch a heavy workflow when:
- Prompt is vague ("继续", "下一步") on a mature repo with multiple valid routes;
- Scope sits between S4b (local feature) and S4c (architecture-changing feature);
- Repo code and `docs/ARCHITECTURE.md` have visibly diverged.

Ask concisely (max 10 lines): **Observed State** (2–3 bullets) + **2–4 numbered options** (phase + exact skill chain, mark recommended) → wait for user's pick.

---

## 6. Complete Skill Index & Wiring Map

| Skill | Category | Loop / Phase | Role & Trigger |
|---|---|---|---|
| `setup-matt-pocock-skills` | Setup | Pre-S0 | Configure Spec/Ticket destination & doc paths |
| `grill-with-docs` | Entry | Outer (S0, S4c) | Structured requirement interview; writes `GLOSSARY.md` & ADRs |
| `grill-me` | Entry | Fast-track (S0, S4b) | Lightweight requirement interrogation without full doc scaffolding |
| `grilling` | Core Engine | Companion | Underlying questioning engine required by `grill-with-docs`, `grill-me`, `spark-architecture-design`, `improve-codebase-architecture` |
| `domain-modeling` | Core Engine | Companion | Manages `GLOSSARY.md` & `docs/adr/`; required by `grill-with-docs` |
| `to-spec` | Entry | Outer (S0, S4c) | Distills aligned conversation into structured Spec without re-asking |
| `spark-architecture-design` | Entry | Outer (S1, S4c) | Produces `docs/ARCHITECTURE.md` (strict OOP, unidirectional layers, parallel utilities, high-craft patterns, callback IoC) |
| `codebase-design` | Core Engine | Companion | Deep-module design discipline paired with `spark-architecture-design` & refactoring |
| `prototype` | Entry (Opt.) | Outer (S1) | Disposable spike to validate risky mechanics/perf before locking architecture |
| `to-tickets` | Entry | Outer (S2, S4c) | Slices Spec + Architecture into vertical, dependency-ordered tickets |
| `create-verification-skill` | Entry | Outer→Inner (S3a) | Generates project-specific end-to-end runtime verification skill + Feature Map |
| `implement` | Entry | Inner (S3b, S4b) | Executes one ticket end-to-end; orchestrates `tdd` and `code-review` |
| `tdd` | Core / Entry | Inner (S3b, S4a) | Seam-first Red-Green-Refactor unit/behavior testing |
| `code-review` | Core / Entry | Inner (S3b, S4a) | Reviews diff against coding standards, Spec, and `docs/ARCHITECTURE.md` |
| `diagnosing-bugs` | Entry | Inner / Maint (S3c, S4a) | Evidence-based bug root-cause isolation, fix, and regression testing |
| `maintain-verification-skill` | Entry | Maint (S4b, S5) | Syncs and re-runs the project verification skill after code/flow changes |
| `improve-codebase-architecture` | Entry | Periodic (S5) | Audits whole codebase for shallow modules & churn hotspots; outputs HTML comparison report |
| `retro` | Entry | Wrap-up (S5) | Reviews completed session for wasted tool calls, navigation friction, and workflow leaks |
| `correct` | Entry | Wrap-up / Maint (S3c, S4a, S5) | Pushes recurring AI mistakes down the inverted pyramid (architecture → types → lint → tests → docs) |
| `handoff` | Entry | Cross-Session | Packages state & doc pointers cleanly when switching sessions or nearing context limits |

*(Plus the generated **Project-Specific Verification Skill** created in S3a and executed during S3b / S4a / S4b.)*

---

## 7. Session & Context Hygiene Rules

Always enforce these session boundaries when guiding transitions:
- **Session A (Alignment)**: `grill-with-docs` → `to-spec` stay in the same session so `to-spec` reads the full dialogue directly.
- **Fresh Session for Architecture**: Run `spark-architecture-design` cleanly from Spec + `GLOSSARY.md` + ADRs.
- **Fresh Session per Ticket**: Never pile multiple tickets into one bloated chat; finish one ticket (code + test + verify), then suggest `/handoff` (if partial) or a clean new session for the next ticket.
- **Fresh Session for Architecture Audit**: Always run `improve-codebase-architecture` in a clean session.
- **Same Session for Retro**: Run `retro` at the end of the session you want to audit (while its tool trace is still in context).

---

## 8. Router Output Format (When Triggered)

Every time `/spark-code-flow` is invoked, respond concisely in this structure before launching the next skill:

1. **当前阶段判断**：`<State ID + 中文阶段名>`（附 1–2 行仓库/上下文判据）
2. **推荐执行链路**：明确写出本步调用的 Skill 以及上下游衔接（例如：`执行 /spark-architecture-design → 完成后切新会话跑 /to-tickets`）
3. **会话建议**：留在当前会话 / 建议先 `/handoff` 后开新会话
4. **下一步动作**：
   - 若状态明确且与用户指令一致：直接说明将切入对应 Skill 并开始执行。
   - 若存在歧义（命中 Section 5）：列出 2–4 个带编号的清晰选项，等待用户拍板。
