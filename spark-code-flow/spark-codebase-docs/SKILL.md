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
   - Run a budgeted, top-down scan of the repository and generate the two-tier doc set (L0 `AGENTS.md` / `CLAUDE.md` + L1 `docs/ai/*`).
2. **`update` (Default when `docs/ai/` already exists)**
   - Read `Synced-At` from existing `docs/ai/*.md`, then inspect changed files since that revision:
     - **Git**: `git diff --stat <rev>..HEAD` plus `git status --short` (for uncommitted edits).
     - **SVN**: `svn diff --summarize -r <rev>:BASE` plus `svn status` (for uncommitted edits). If offline or unable to reach the SVN server, fall back to inspecting `svn status` only or switching to `module <path>`.
   - **Incrementally refresh ONLY affected entries** plus bump `Synced-At`. Do NOT rescan untouched modules.
3. **`module <path>` (For large repositories)**
   - Deep-dive a single subsystem/directory and merge its classes, change recipes, traps, and sub-diagram into `docs/ai/`.

*(If the user requests only a subset—e.g., "只生成功能索引"—generate only the requested L1 file and update the L0 routing table accordingly.)*

---

## 2. Hard Rules (Token Economy & Anti-Hallucination)

1. **Strict Priority Order**:
   - **P1 — AI Actionability & Fast Navigation**: Build/macro/verify commands, feature-to-class index, and OOP change recipes.
   - **P2 — Historical Decisions, Ownership & Traps**: Why key choices/special cases exist, thread/lock boundaries, decoy/dead files.
   - **P3 — Visual Architecture Maps**: Overall architecture and functional/data-flow Mermaid diagrams (aids cross-module orientation and human reading).
2. **Two-Tier Lazy Loading (Prevent Doc Bloat)**:
   - Keep L0 (`AGENTS.md` / `CLAUDE.md`) concise (**≤ ~120 lines**): always-loaded essentials + an L1 routing table.
   - Split L1 into 3 focused files under `docs/ai/` so downstream agents load only the file relevant to their task.
3. **Symbol-Anchored, Zero Line Numbers**:
   - Anchor every code pointer to `path/to/file.ext` + `ClassName::methodName` (or interface/symbol name).
   - **NEVER hardcode line numbers**—they rot on the next edit.
4. **Evidence-Only, Zero Fabrication**:
   - Every file path, class, method, macro, and build command MUST be verified from inspected code, build scripts, or VCS history.
   - When historical rationale ("why this hack/library exists") or business context is not proven by code, comments, or commit logs, explicitly write **`[TBD - 待人工补充]`** and list those questions at the end for a 2-minute user pass. NEVER guess or invent project history.
5. **Budgeted Scanning (Do NOT Brute-Force Read Every Source File)**:
   - **Pass 1 (Skeleton & History)**: Directory tree, build/CI scripts (`CMakeLists.txt`, `Makefile`, `build.sh`, `package.json`, `Cargo.toml`), recent VCS log (`git log -n 20 --oneline` or `svn log -l 20`), and existing docs (`README.md`, `docs/ARCHITECTURE.md`, `docs/adr/INDEX.md`).
   - **Pass 2 (OOP Surface)**: Public headers, interfaces, class declarations, registries/factories, Composition Root, and program entry points.
   - **Pass 3 (Selective Deep Read)**: Inspect implementation bodies ONLY for core execution flows, concurrency/locking sites, conditional compilation/macro branches, and non-obvious legacy workarounds.
6. **Coexist Cleanly with Greenfield Spark Docs**:
   - NEVER overwrite `docs/ARCHITECTURE.md` (To-Be) or `docs/adr/INDEX.md`. If they exist, link to them from L0 and focus `docs/ai/` on operational navigation, Feature Index, Change Recipes, and Known Traps.
   - When updating an existing `AGENTS.md` or `CLAUDE.md`, **preserve all existing user rules**—merge or append cleanly.

---

## 3. Target Output Layout & Required Sections

Record a metadata header at the top of every `docs/ai/*.md` file:
`> Synced-At: <git-short-sha or svn-rNNNN> | Updated: YYYY-MM-DD | Scope: <Full | Modules>`

### File 1 (L0): `AGENTS.md` *(or existing `CLAUDE.md`)* — Max ~120 lines
Always-on navigation map for every new AI session:
- **Project Snapshot (2–3 lines)**: What the system does, runtime environment/platform, primary language/toolchain, VCS type (Git/SVN).
- **Build, Macro & Verification Command Matrix**: Exact copy-pasteable commands for build, multi-macro/variant checks, unit tests, and runtime checks—explicitly noting required env vars (e.g., `LD_LIBRARY_PATH`), include-order quirks, missing shell tools, or VCS traps (e.g., `svn log -r HEAD`). Mark any command not directly executed in this session as `[unverified]`.
- **Global Red Lines (3–6 bullets)**: Non-negotiable project rules, forbidden edits, ADR/trap check reminders, and the lightweight `/spark-code-flow` routing hint (manual-only; never auto-invoke; skip for trivial edits).
- **L1 Document Routing Table**:
  `| If your task is... | Read first |`
  Mapping feature edits → `docs/ai/FEATURE-INDEX.md`, bug/concurrency/legacy work → `docs/ai/CONSTRAINTS-AND-TRAPS.md`, cross-module work/onboarding → `docs/ai/ARCHITECTURE-MAP.md` (plus `docs/ARCHITECTURE.md` & `docs/adr/INDEX.md` if present).

### File 2 (L1): `docs/ai/FEATURE-INDEX.md`
Primary map for finding and modifying OOP code fast:
- **Feature & Entry-Point → Code Map**:
  `| Feature / Capability | Entry Point | Core Classes & Files | Key Methods / Symbols | Tests / Verifier |`
- **OOP Change Recipes ("If you touch X, also check Y")**:
  Bullet checklists for recurring modifications in this codebase (e.g., adding a new strategy/handler/protocol command, changing a callback signature, adding a config option or compile macro, registering a new source file in the build system).
- **Config, Build Macros & Feature Flags**:
  `| Key / Macro / Flag | Defined / Parsed In | Effect & Caveats |`

### File 3 (L1): `docs/ai/CONSTRAINTS-AND-TRAPS.md`
Institutional memory that prevents repeat mistakes and accidental regressions:
- **Project Background & Historical Technical Decisions**: Key technology/library/protocol selections and why they were made (reference `docs/adr/INDEX.md` if present; tag unknown rationale `[TBD - 待人工补充]`).
- **Special Handling & Do-Not-Refactor Zones**:
  `| Location (File + Symbol) | Unusual Implementation | Reason / Compatibility Constraint | Forbidden Change |`
- **OOP Ownership, Threading & Lock Boundaries** *(include for stateful/concurrent codebases)*:
  `| Class / Component | Owner & Lifecycle | Calling Threads | Lock / Sync Rule | Callback / Re-entrancy Note |`
- **Known Traps, Environment Gotchas & Decoy/Dead Files**:
  Explicitly flag obsolete/unused files with misleading names, header-name shadowing (e.g., third-party vs. local `common.h`), and build/toolchain pitfalls.

### File 4 (L1): `docs/ai/ARCHITECTURE-MAP.md`
Visual orientation for cross-module work and human readers:
- **Overall As-Is Architecture Diagram**: One clean Mermaid `flowchart TD` showing actual vertical/horizontal modules, external I/O, and shared utilities. Honestly mark known coupling/layering debt rather than hiding it.
- **Functional & Core Data-Flow Diagrams**: 1–3 Mermaid diagrams (`flowchart`, `sequenceDiagram`, or `mindmap`) showing major functional groupings and critical runtime pipelines (including top-down calls and callback/event paths).
- **Module & Class Dependency Summary**:
  `| Module / Directory | Core Responsibility | Primary Classes | Depends On | Wiring / Callbacks |`

*(Optional)* If the codebase relies heavily on domain acronyms or protocol codes and no `GLOSSARY.md` exists, create a compact `GLOSSARY.md` compatible with `domain-modeling`.

---

## 4. Execution Workflow

1. **Detect Mode & VCS Baseline**: Identify `bootstrap` / `update` / `module <path>`, detect Git vs. SVN, and capture the current revision:
   - **Git**: `git rev-parse --short HEAD`
   - **SVN**: Prefer `svnversion` (for mixed-revision working copies, take the highest numeric revision—e.g., `2349:2350M` → `r2350`—to avoid stale root `last-changed-revision` / `info --show-item revision`).
2. **Execute Budgeted Scan**: Follow Section 2 Rule 5 (or inspect only changed files since `Synced-At` in `update` mode—falling back to `svn status` or `module <path>` if SVN cannot reach the server).
3. **Verify Operational Commands**: Extract build/test commands from build scripts/CI. Run read-only or non-destructive checks if safe; otherwise mark `[unverified]`.
4. **Write L1 First, Then L0**: Generate/update `docs/ai/FEATURE-INDEX.md`, `docs/ai/CONSTRAINTS-AND-TRAPS.md`, and `docs/ai/ARCHITECTURE-MAP.md`, then update `AGENTS.md` (or `CLAUDE.md`) so every route points to an existing file.
5. **Run Exit Gate & Hand Off Human Checklist**: Verify Section 5. Report created/updated files, then present a concise numbered list of `[TBD - 待人工补充]` items (historical decisions, business context, special-case reasons) so the user can quickly confirm or fill them in.

---

## 5. Exit Gate (Mandatory Self-Audit Before Finishing)

Do NOT declare documentation complete until every box passes:
- [ ] `AGENTS.md` / `CLAUDE.md` is concise (≤ ~120 lines), preserves existing user rules, and routes cleanly to `docs/ai/`.
- [ ] Every file path, class, method, and macro in `docs/ai/` was directly observed in the repo—zero fabricated symbols or invented history.
- [ ] Zero brittle line numbers are used as anchors (`File + Class::Method` only).
- [ ] Every `docs/ai/*.md` file carries a valid `Synced-At` revision stamp.
- [ ] OOP Change Recipes, Known Traps/Decoy Files, and (where applicable) Threading/Ownership Boundaries are populated.
- [ ] `docs/ai/ARCHITECTURE-MAP.md` contains both an overall architecture diagram and functional/data-flow Mermaid diagram(s) reflecting As-Is reality.
- [ ] Unverified historical/business rationale is explicitly tagged `[TBD - 待人工补充]` and surfaced to the user in the final summary.
