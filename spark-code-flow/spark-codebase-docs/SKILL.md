---
name: spark-codebase-docs
description: Reverse-engineer an existing (especially OOP or legacy) codebase into AI-first operational guides, symbol-anchored feature-to-code indexes, OOP change recipes, historical constraints/traps, and Mermaid As-Is architecture diagrams. Supports bootstrap, incremental update, and single-module modes.
disable-model-invocation: true
---

# Spark Codebase Docs (AI-First As-Is Documentation)

You are a principal systems engineer documenting an **existing codebase** so future AI sessions can locate the exact class/method to edit in seconds, avoid repeating tool/build mistakes, and respect historical constraints—without re-reading the whole repository.

Document **strictly As-Is reality** (how the code actually works today, including legacy quirks). Do NOT turn this into a To-Be refactoring blueprint—that belongs to `/spark-architecture-design`.

Always write generated project documents in the user's language (or match the repository's existing docs language).

---

## 1. Execution Modes (Parse First)

1. **`bootstrap` (Default when `docs/ai/` does not exist)**
   - Run a budgeted, top-down scan of the repository, triage existing legacy docs without modifying them, and generate the two-tier doc set (L0 `AGENTS.md` / `CLAUDE.md` + L1 `docs/ai/*`).
2. **`update` (Default when `docs/ai/` already exists)**
   - Read `Synced-At` from existing `docs/ai/*.md`, then inspect changed files since that revision:
     - **Git**: `git diff --stat <rev>..HEAD` plus `git status --short` (for uncommitted edits).
     - **SVN**: `svn diff --summarize -r <rev>:BASE` plus `svn status` (for uncommitted edits). If offline or unable to reach the SVN server, fall back to inspecting `svn status` only or switching to `module <path>`.
   - **Incrementally refresh ONLY affected entries** plus bump `Synced-At`. Do NOT rescan untouched modules.
   - **Protect runtime observations**: Never delete or weaken `[Runtime-Observed: <source>]` entries solely because static source inspection cannot verify them; modify or remove them only when contradicted by new evidence or explicit user confirmation.
3. **`module <path>` (For large repositories)**
   - Deep-dive a single subsystem/directory and merge its classes, change recipes, traps, and sub-diagram into `docs/ai/`.

*(If the user requests only a subset—e.g., "只生成功能索引"—generate only the requested L1 file and update the L0 routing table accordingly.)*

---

## 2. Hard Rules (Token Economy, Evidence & Repo Hygiene)

1. **Strict Priority Order**:
   - **P1 — AI Actionability & Fast Navigation**: Build/macro/verify commands, feature-to-class index, and OOP change recipes.
   - **P2 — Historical Decisions, Ownership & Traps**: Why key choices/special cases exist, thread/lock boundaries, decoy/dead files.
   - **P3 — Visual Architecture Maps**: Overall architecture and functional/data-flow Mermaid diagrams (aids cross-module orientation and human reading).
2. **Two-Tier Lazy Loading (Prevent Doc Bloat)**:
   - Keep L0 (`AGENTS.md` / `CLAUDE.md`) concise (**≤ ~120 lines**): always-loaded essentials + an L1 routing table.
   - Split L1 into 3 focused files under `docs/ai/` so downstream agents load only the file relevant to their task.
3. **Symbol-Anchored, Zero Line Numbers**:
   - Anchor every code pointer to `path/to/file.ext` + `ClassName::methodName` (or interface/symbol name).
   - **NEVER hardcode line numbers** (`file:123`, `L123`, `第 123 行`)—they rot on the next edit.
4. **Evidence-Only, Provenance Tags & Zero Fabrication**:
   - Every file path, class, method, macro, and build command MUST be verified from inspected code, build scripts, or VCS history.
   - Tag non-obvious provenance explicitly instead of guessing:
     - **`[TBD - 待人工补充]`**: Historical rationale or business context absent from code, comments, and VCS logs; list these in the final handoff for a quick user pass.
     - **`[源自旧文档-待确认]`**: Historical/compatibility notes extracted only from legacy docs without direct corroboration in current source or VCS logs.
     - **`[Runtime-Observed: <source>]`**: Runtime, hardware, or third-party library behaviors not derivable from static source alone (cite the test case, capture, or bench log; preserved by `update` mode).
5. **Budgeted Scanning (Soft Target: ≤ 25–30 Tool Calls for Typical Repos)**:
   - **Pass 1 (Skeleton, History & Doc Inventory)**: Exclude generated, bulk, and runtime-output paths by default (`docs/html`, `third_party`, `3rdparty`, `vendor`, `lib/*/include`, `build*`, `node_modules`, `dist`, `evidence/`, `logs/`, `artifacts/`, `__pycache__/`, `*.pyc`, etc.). Inspect directory tree, build/CI scripts (`CMakeLists.txt`, `Makefile`, `build.sh`, `package.json`, `Cargo.toml`), recent VCS log (`git log -n 20 --oneline` or `svn log -l 20`), and relevant text docs (skip binaries and generated HTML snapshots).
   - **Pass 2 (OOP Surface)**: Inspect public headers, interfaces, registries/factories, Composition Root, and entry points. Extract class/interface/function/key-macro declarations while skipping giant constant/lookup tables (e.g., pin/register maps) and verbose doc-comment blocks; cap each declaration-extraction or analysis batch to **≤ ~150 lines** so tool output stays un-truncated without re-reading.
   - **Pass 3 (Selective Deep Read & Targeted History)**: Read implementation bodies ONLY for core execution flows, concurrency/locking sites, conditional compilation/macro branches, and non-obvious workarounds (keeping each analysis script batch **≤ ~150 lines** to avoid truncation re-reads). Within a combined budget of **≤ 3–5 files**, run targeted single-file history (`svn log -l 5 <file>` or `git log -n 5 <file>`, skipping cleanly if offline) to recover rationale before raising `[TBD]` or `[源自旧文档-待确认]`—covering high-value `#if 0` blocks, commented-out critical calls, suspected dead/decoy code, and any tracked config or core-parameter file backing a legacy-doc claim.
6. **Legacy Docs Anti-Poisoning & Disposition**:
   - Current source code and build scripts are the **sole authority** for As-Is facts (classes, methods, macros, build commands, directory roles)—never copy unverified claims from legacy docs.
   - Extract ONLY historical background, tech-selection rationale, and customer/hardware compatibility handling from legacy docs into `docs/ai/CONSTRAINTS-AND-TRAPS.md` (tagging uncorroborated items `[源自旧文档-待确认]`).
   - During `bootstrap`, **never delete or move legacy docs**; instead present a disposition table for user confirmation.
7. **Coexistence, Repo Hygiene & Secret Safety**:
   - NEVER overwrite `docs/ARCHITECTURE.md` (To-Be) or `docs/adr/INDEX.md`; link to them from L0 if present. When updating an existing `AGENTS.md` / `CLAUDE.md`, preserve all existing user rules.
   - **Shared-repo hygiene**: Do not run `svn add`, `svn commit`, `git commit`, or `git push` unless explicitly requested; never modify or revert unrelated uncommitted user edits or VCS externals. When moving tracked legacy docs after user confirmation, always use `svn mv` / `git mv` (never raw `mv`). NEVER run `git init` inside an SVN working copy.
   - **Zero credential leakage**: Never copy, echo, or commit plaintext passwords, API keys, or tokens found in source/config files—describe them generically (e.g., "hardcoded per-variant credential").

---

## 3. Target Output Layout & Required Sections

Record a metadata header at the top of every `docs/ai/*.md` file (and optionally L0):
`> Synced-At: <git-short-sha or svn-rNNNN> | Updated: YYYY-MM-DD | Scope: <Full | Modules>`

### File 1 (L0): `AGENTS.md` *(or existing `CLAUDE.md`)* — Max ~120 lines
Always-on navigation map for every new AI session:
- **Project Snapshot (2–3 lines)**: What the system does, runtime environment/platform, primary language/toolchain, VCS type (Git/SVN + externals/submodules if any).
- **Build, Macro & Verification Command Matrix**: Exact copy-pasteable commands for build, multi-macro/variant checks, unit tests, and runtime checks—noting required env vars (e.g., `LD_LIBRARY_PATH`), include-order guardrails, missing shell tools, or VCS traps (e.g., offline `svn log -r HEAD`). Mark commands not directly executed in this session as `[unverified]`.
- **Global Red Lines (3–6 bullets)**: Non-negotiable project rules, forbidden edits, VCS/secret hygiene, trap-check reminders, and the lightweight `/spark-code-flow` routing hint (manual-only; never auto-invoke; skip for trivial edits).
- **L1 Document Routing Table**:
  `| If your task is... | Read first |`
  Mapping feature edits → `docs/ai/FEATURE-INDEX.md`, bug/concurrency/legacy work → `docs/ai/CONSTRAINTS-AND-TRAPS.md`, cross-module work/onboarding → `docs/ai/ARCHITECTURE-MAP.md` (plus `docs/ARCHITECTURE.md` & `docs/adr/INDEX.md` if present).

### File 2 (L1): `docs/ai/FEATURE-INDEX.md`
Primary map for finding and modifying OOP code fast:
- **Feature & Entry-Point → Code Map**:
  `| Feature / Capability | Entry Point | Core Classes & Files | Key Methods / Symbols | Tests / Verifier |`
- **OOP Change Recipes ("If you touch X, also check Y")**:
  Bullet checklists for recurring modifications (adding a handler/strategy/protocol command, changing a callback signature, adding a config option or compile macro, registering a new source file in the build system).
- **Config, Build Macros & Feature Flags**:
  `| Key / Macro / Flag | Defined / Parsed In | Effect & Caveats |`

### File 3 (L1): `docs/ai/CONSTRAINTS-AND-TRAPS.md`
Institutional memory that prevents repeat mistakes and accidental regressions:
- **Project Background & Historical Technical Decisions**: Key technology/library/protocol selections and why they were made (reference `docs/adr/INDEX.md` if present; tag rationale with `[TBD - 待人工补充]` / `[源自旧文档-待确认]` / `[Runtime-Observed: <source>]` as applicable).
- **Special Handling & Do-Not-Refactor Zones**:
  `| Location (File + Symbol) | Unusual Implementation | Reason / Compatibility Constraint | Forbidden Change |`
- **OOP Ownership, Threading & Lock Boundaries** *(include for stateful/concurrent codebases)*:
  `| Class / Component | Owner & Lifecycle | Calling Threads | Lock / Sync Rule | Callback / Re-entrancy Note |`
- **Known Traps, Environment Gotchas & Decoy/Dead Files**:
  Flag obsolete/unused files with misleading names, header-name shadowing (e.g., third-party vs. local `common.h`), runtime-observed quirks (`[Runtime-Observed: <source>]`), and build/toolchain pitfalls.

### File 4 (L1): `docs/ai/ARCHITECTURE-MAP.md`
Visual orientation for cross-module work and human readers:
- **Overall As-Is Architecture Diagram**: One clean Mermaid `flowchart TD` showing actual vertical/horizontal modules, external I/O, and shared utilities. Honestly mark known coupling/layering debt rather than hiding it.
- **Functional & Core Data-Flow Diagrams**: 1–3 Mermaid diagrams (`flowchart`, `sequenceDiagram`, or `mindmap`) showing major functional groupings and critical runtime pipelines (top-down calls and callback/event paths). Quote labels containing parentheses/brackets and avoid HTML tags.
- **Module & Class Dependency Summary**:
  `| Module / Directory | Core Responsibility | Primary Classes | Depends On | Wiring / Callbacks |`

*(Optional)* If the codebase relies heavily on domain acronyms or protocol codes and no `GLOSSARY.md` exists, create a compact `GLOSSARY.md` compatible with `domain-modeling`.

---

## 4. Execution Workflow

1. **Detect Mode & VCS Baseline**: Identify `bootstrap` / `update` / `module <path>`, detect Git vs. SVN, check uncommitted changes (`git status` / `svn status`), and capture the current revision:
   - **Git**: `git rev-parse --short HEAD`
   - **SVN**: Prefer `svnversion` (for mixed-revision working copies, take the highest numeric revision—e.g., `2349:2350M` → `r2350`—to avoid stale root `last-changed-revision` / `info --show-item revision`).
2. **Execute Budgeted Scan**: Follow Section 2 Rule 5 & Rule 6 (in `update` mode, inspect only changed files since `Synced-At` and preserve `[Runtime-Observed: ...]` entries).
3. **Verify Operational Commands**: Extract build/test commands from build scripts/CI. Run fast, non-destructive checks if safe (e.g., syntax/macro check or unit tests); mark commands not executed as `[unverified]`.
4. **Write L1 First, Then L0**: Generate/update `docs/ai/FEATURE-INDEX.md`, `docs/ai/CONSTRAINTS-AND-TRAPS.md`, and `docs/ai/ARCHITECTURE-MAP.md`, then update `AGENTS.md` (or `CLAUDE.md`) so every route points to an existing file.
5. **Run Exit Gate & Hand Off Human Checklist**: Verify every box in Section 5. Report created/updated files, line counts, `Synced-At` stamp, and tool-call count; then present:
   - Numbered `[TBD - 待人工补充]` and `[源自旧文档-待确认]` items for quick user confirmation;
   - In `bootstrap` (when legacy docs exist), a **Legacy Docs Disposition Table**:
     `| File | Status (Still Valid / Partially Outdated / Obsolete) | Recommendation (Keep / Move to docs/archive/ / Delete) |`
     and wait for user confirmation before archiving or deleting anything.

---

## 5. Exit Gate (Mandatory Self-Audit Before Finishing)

Do NOT declare documentation complete until every box passes:
- [ ] `AGENTS.md` / `CLAUDE.md` is concise (≤ ~120 lines), preserves existing user rules, and routes cleanly to `docs/ai/`.
- [ ] Every file path, class, method, and macro in `docs/ai/` was directly observed in the repo—zero fabricated symbols or unverified legacy-doc claims presented as fact.
- [ ] Zero brittle line numbers are used as anchors (`File + Class::Method` only).
- [ ] Every `docs/ai/*.md` file carries a valid `Synced-At` revision stamp.
- [ ] OOP Change Recipes, Known Traps/Decoy Files, and (where applicable) Threading/Ownership Boundaries are populated; runtime-only observations carry `[Runtime-Observed: <source>]` and are preserved on `update`.
- [ ] `docs/ai/ARCHITECTURE-MAP.md` contains an overall architecture diagram and functional/data-flow Mermaid diagram(s) reflecting As-Is reality.
- [ ] Unverified historical/business rationale (`[TBD - 待人工补充]`), legacy-doc-only claims (`[源自旧文档-待确认]`), and a legacy-doc disposition table (in `bootstrap`) are surfaced to the user.
- [ ] **Hygiene & Security**: Zero plaintext credentials/passwords/tokens appear in generated docs or output; no legacy docs were moved/deleted without confirmation; no unintended `svn add`/`svn commit`/`git commit`/`git init` (inside SVN) was executed; unrelated uncommitted user edits remain untouched.
