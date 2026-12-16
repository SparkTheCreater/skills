# Spark Code Flow

一套**开箱即用、状态感知型（State-Aware）AI 工程开发工作流**。本目录已集成 **23 个即装即用的 Skill**（3 个自建核心编排、架构与存量建档 Skill + 20 个精选社区原子 Skill），将存量建档、需求对齐、严格分层架构设计、垂直切片拆单、TDD 开发、运行时取证验证、架构体检与复盘固化串联成闭环。

支持 **Claude Code、Cursor、Antigravity、Codex CLI 及 Orca**；**无需 Orca 也能完整运行**，在 Orca 环境下则可自动切换为独立 `git worktree` 多 Worker 编排。

---

## 目录结构（内置 23 个 Skill）

```text
spark-code-flow/
├── README.md
├── spark-code-flow/               # [自建] 总控路由、状态机、help 速查与 auto 自动调度
├── spark-architecture-design/     # [自建] 严格单向分层 OOP + 并列工具层 + 设计模式 + 回调 IoC
├── spark-codebase-docs/           # [自建] 存量/OOP 项目逆向建档（L0 AI 指南 + 功能索引/改动配方 + 历史约束排雷 + 现状架构图）
├── setup-matt-pocock-skills/      # [Matt] 初始化仓库 Spec/Ticket 存放目标与文档路径
├── grill-with-docs/               # [Matt] 深度需求访谈，沉淀 GLOSSARY.md 与初始 ADR
├── grill-me/                      # [Matt] 轻量级需求追问（快车道）
├── grilling/                      # [Matt] 底层追问引擎（被多个入口 Skill 自动调用）
├── domain-modeling/               # [Matt] 领域建模与术语/ADR 维护引擎
├── to-spec/                       # [Matt] 将已对齐会话提炼为结构化 Spec
├── codebase-design/               # [Matt] 深模块设计原则（配合架构与重构）
├── prototype/                     # [Matt] 高风险机制一次性原型验证
├── to-tickets/                    # [Matt] 按垂直切片拆解带依赖顺序的 Ticket
├── implement/                     # [Matt] 单 Ticket 交付闭环（调度 tdd + code-review）
├── tdd/                           # [Matt] 接口边界（seam）优先的红-绿-重构测试
├── code-review/                   # [Matt] 对照 Spec 与架构蓝图审查 Diff
├── diagnosing-bugs/               # [Matt] 证据驱动的根因定位与回归修复
├── improve-codebase-architecture/ # [Matt] 全库浅模块体检与 HTML 重构对比报告
├── retro/                         # [Matt] 会话级工作流与工具调用复盘
├── writing-for-agents/            # [Matt] Agent 引导文档写作规范（供 retro 等优化 AGENTS.md/Skills 时调用）
├── handoff/                       # [Matt] 跨会话进度打包与上下文交接
├── create-verification-skill/     # [P-Stack] 生成项目专属端到端运行时验证 Skill
├── maintain-verification-skill/   # [P-Stack] 随代码演进同步并实测验证 Skill
└── correct/                       # [P-Stack] 倒金字塔防错（把教训固化进架构/类型/Lint/测试）
```

---

## 核心特性

- **开箱即用，减少拼装踩坑**：23 个 Skill 已补齐上游薄壳依赖（如 `grilling`/`domain-modeling`/`writing-for-agents`）并规避同名冲突（统一采用 Matt 版 `tdd`），复制子目录即可使用。
- **状态感知路由（S0–S5）**：通过只读探针检查 Git、文档、架构蓝图、Ticket 与验证脚手架，识别当前工程阶段并调度对应链路；信息不足或改动半径模糊时先向用户确认，避免盲目执行。
- **跨工具自适应运行**：在 **Orca** 下自动切换为 Coordinator 编排 worktree 隔离 Worker；在 **Cursor / Claude Code / Antigravity** 等非 Orca 环境下自动降级为独立子 Agent 或单 Ticket 检查点模式。
- **严格分层与高质感架构约束**：写代码前先用 `spark-architecture-design` 锁定单向垂直分层、叶子级并列工具层、按职责分文件的严格 OOP、贴合变化点的设计模式以及下层定义接口由上层注册的回调控制反转（IoC）。
- **机械裁判与 3 次失败熔断**：在 `auto` 模式下，以依赖边界检查、TDD 单测、反弱化测试审计与运行时取证作为硬门禁；同一 Ticket 连续失败 3 次或出现硬冲突时立即熔断并输出 `BLOCKED.md`。
- **零延迟速查通道**：`/spark-code-flow help` 跳过仓库扫描，直接输出全流程与单 Skill 说明。

---

## 工作流全景图

整条流水线分为**外循环（项目/大需求级：对齐、设计、拆单）**与**内循环（单 Ticket 级：每单独立干净上下文）**：

```mermaid
flowchart TD
    Start(["/spark-code-flow [目标 | auto | help]"]) --> HelpCheck{"是否为 help 请求?"}
    HelpCheck -- 是 --> FastHelp["零探测直出速查手册"]
    HelpCheck -- 否 --> Probe["只读探测: Git/SVN / Docs(含 docs/ai) / Tickets / Verifier / 运行环境"]

    Probe --> S0["S0 冷启动 & 定需求<br/>setup → grill-with-docs → to-spec"]
    Probe --> S1["S1 架构设计<br/>spark-architecture-design + codebase-design<br/>(高风险先 prototype)"]
    Probe --> S2["S2 拆解垂直切片<br/>to-tickets"]
    Probe --> S3["S3 开发与测试内循环"]
    Probe --> S4["S4 开发完成: 维护 / 迭代"]
    Probe --> S5["S5 建档 / 体检 / 复盘 / 交接"]

    S0 -- "Spec 就绪 (切新会话)" --> S1
    S1 -- "auto 模式默认在此停一次确认<br/>docs/ARCHITECTURE.md 落盘" --> S2
    S2 -- "Ticket #1 必须先独立完成" --> S3a["S3a 底座卡点 (Ticket #1)<br/>最小骨架 + 自动依赖检查 + create-verification-skill"]

    S3 --> S3a
    S3a -- "底座验证全绿" --> S3b["S3b 单 Ticket 内循环 (每单独立上下文)<br/>implement (tdd + code-review) → 项目验证 Skill"]
    S3b -- "测试/验证失败" --> S3c["S3c 排错修复<br/>diagnosing-bugs → correct"]
    S3c -- "重试 ≤ 3 次" --> S3b
    S3c -- "连续失败 3 次 / 硬冲突" --> Breaker["熔断停止: 写入 BLOCKED.md"]
    S3b -- "全部 Ticket 完成" --> Accept["输出最终验收报告"]

    S4 --> S4a["S4a 修 Bug: 读 CONSTRAINTS-AND-TRAPS/ADR → diagnosing-bugs → tdd → code-review → 验证 → correct"]
    S4 --> S4b["S4b 小需求: 读 FEATURE-INDEX → grill-me → implement → 验证 → maintain-verification-skill"]
    S4 --> S4c["S4c 大需求: 重入 S0 → S1 → S2 → S3"]

    S5 --> S5Detail["spark-codebase-docs / improve-codebase-architecture /<br/>retro / correct / maintain-verification-skill / handoff"]
```

---

## 快速安装

### 第一步：克隆仓库

```bash
git clone https://github.com/SparkTheCreater/skills.git
```

### 第二步：将 23 个 Skill 目录安装到你的 AI 工具

各工具常用 skills 目录参考（实际路径可能随工具版本略有差异，请以所用版本文档为准）：

| 工具 / 环境 | 项目级目录（推荐） | 全局目录 | 说明 |
|---|---|---|---|
| **Claude Code** | `<目标项目>/.claude/skills/` | `~/.claude/skills/` | 放入 23 个子目录即可通过 `/spark-code-flow` 呼出 |
| **Cursor** | `<目标项目>/.cursor/skills/` | `~/.cursor/skills/` | 可用软链接指向 `.agents/skills/` 与其他工具共用 |
| **Antigravity** | `<目标项目>/.agents/skills/` | `~/.agents/skills/` | 若 `~/.gemini/config/skills/` 下存在同名旧目录，注意避免覆盖 |
| **Orca** | `<目标项目>/.agents/skills/` | `~/.agents/skills/` | 如需启用多 Worker 自动编排，额外执行下方可选步骤 |

在执行 `git clone` 的同级目录下运行以下命令，**一键复制 23 个 Skill 子目录（自动排除本 README.md）**：

* **macOS / Linux**：
  ```bash
  # 将 TARGET 替换为你所用工具的目录，例如 ~/.claude/skills 或 <目标项目>/.agents/skills
  TARGET="<目标项目>/.agents/skills"
  mkdir -p "$TARGET"
  find skills/spark-code-flow -mindepth 1 -maxdepth 1 -type d -exec cp -r {} "$TARGET/" \;
  ```

* **Windows (PowerShell)**：
  ```powershell
  $Target = "<目标项目>\.agents\skills"
  New-Item -ItemType Directory -Force -Path $Target | Out-Null
  Get-ChildItem -Path "skills\spark-code-flow" -Directory | ForEach-Object {
      Copy-Item -Path $_.FullName -Destination $Target -Recurse -Force
  }
  ```

* **多工具共用一份目录（macOS / Linux 推荐）**：先安装到 `<目标项目>/.agents/skills`，再为 Claude Code / Cursor 建软链接避免多份拷贝不同步：
  ```bash
  cd <目标项目>
  mkdir -p .claude .cursor
  ln -s ../.agents/skills .claude/skills
  ln -s ../.agents/skills .cursor/skills
  ```

#### （可选）仅 Orca 用户：安装官方 `orchestration` 技能

非 Orca 用户请跳过此步。Orca 用户安装后可在 `auto` 模式下启用 worktree 隔离的多 Worker 调度：

```bash
npx skills add https://github.com/stablyai/orca --skill orchestration --global
```

### 第三步：初始化目标项目（每个新项目只需一次）

1. 在目标项目内运行 `/setup-matt-pocock-skills`，选定 Spec 和 Ticket 的存放方式（GitHub Issues、Linear 或本地 `.scratch/`）。
2. *(推荐)* 在目标项目根目录的 `CLAUDE.md` 或 `AGENTS.md` 中补上 3 行轻量路由提示：

```markdown
- Workflow orchestrator: invoke `/spark-code-flow` only when manually triggered by the user for a non-trivial task, phase switch, or unsure which skill applies (never auto-invoke; skip for trivial edits, single-file tweaks, or quick Q&A).
- Architecture source of truth: `docs/ARCHITECTURE.md` (strict unidirectional layering, leaf parallel utilities, callback IoC).
- Decision guardrails: read `docs/adr/INDEX.md` before structural edits or bug fixes; never silently overturn an `Accepted` ADR—escalate or propose a superseding ADR instead.
```

---

## 使用指南

### 核心命令速查

| 命令 | 行为 | 适用场景 |
|---|---|---|
| `/spark-code-flow` | 只读探测仓库状态，判断阶段并给出下一步（模糊时列选项等你确认） | 开新会话、切换阶段、不确定下一步该调哪个 Skill |
| `/spark-code-flow <目标>` | 结合仓库状态与目标意图路由（如 `修一个登录崩溃` / `新增导出功能`） | 有明确任务但想按标准流程执行 |
| `/spark-code-flow auto` | **半自动模式**：若缺架构文档则先跑 S1 并**暂停一次等你确认**，拍板后自动跑完 S2–S3 并交验收报告 | Spec 已敲定，中大型项目希望省心自动推进 |
| `/spark-code-flow auto --full` | **全自动模式**：跳过 S1 人工确认卡点，从架构到测试验收连续跑完 | 边界清晰的小工具或原型项目 |
| `/spark-code-flow help` | 零探测、零延迟直出全流程速查卡 | 快速回顾阶段编号或 Skill 名称 |
| `/spark-code-flow help <主题>` | 定向查看单个阶段（`S0`–`S5`）、单个 Skill、`auto` 或 `session` 规则 | 如 `/spark-code-flow help S3`、`/spark-code-flow help auto` |

---

## 6 大工程阶段详解（S0 – S5）

| 状态 | 阶段名称 | 典型判据 | 标准 Skill 链路 | 会话卫生建议 |
|---|---|---|---|---|
| **S0** | 冷启动 / 初期聊项目 | 空仓库或无 Spec，想法尚模糊 | `setup-matt-pocock-skills`（未配置时）→ `grill-with-docs` → `to-spec` | 留在同一会话完成对齐与落 Spec |
| **S1** | 需求已定，待架构设计 | 已有 Spec / `GLOSSARY.md`，缺 `docs/ARCHITECTURE.md` | `spark-architecture-design`（协同 `codebase-design`；高风险点先 `/prototype`） | 开干净新会话 |
| **S2** | 架构已定，待拆单 | Spec + `docs/ARCHITECTURE.md` 就绪，尚无 Ticket | `to-tickets`（强制 Ticket #1 为最小骨架 + 依赖红线底座） | 视上下文体量，重则先 `/handoff` |
| **S3** | 开发与测试内循环 | 存在待办 Ticket | **S3a**（骨架刚通）：`create-verification-skill`<br>**S3b**（逐单开发）：`implement`（`tdd` + `code-review`）→ 项目验证 Skill<br>**S3c**（疑难排错）：`diagnosing-bugs` → `correct` | **每张 Ticket 独立干净上下文** |
| **S4** | 开发完成：维护与演进 | 主体可运行，进入修补或增需求 | **S4a 修 Bug**：先读 `docs/ai/CONSTRAINTS-AND-TRAPS.md` & `docs/adr/INDEX.md`（若存在）→ `diagnosing-bugs` → `tdd` → `code-review` → 验证 → `correct`<br>**S4b 局部小需求**：先读 `docs/ai/FEATURE-INDEX.md`（若存在）→ `grill-me` → `implement` → 验证 → `maintain-verification-skill`<br>**S4c 跨模块大需求**：重入 S0 → S1 → S2 → S3 | 按改动半径独立会话 |
| **S5** | 建档 / 体检 / 复盘 / 交接 | 里程碑收尾、接盘存量仓库、结构退化、验证过时或上下文膨胀 | `spark-codebase-docs`（`bootstrap`/`update`/`module`）/ `improve-codebase-architecture` / `retro` / `correct` / `maintain-verification-skill` / `handoff` | 建档 `bootstrap` 与架构体检开新会话；`retro` 留在待复盘会话末尾 |

---

## 不用 Orca 能跑 `auto` 模式吗？（跨工具运行时差异）

可以。交互模式（S0–S5）和 `help` 模式在各工具下体验基本一致；执行 `/spark-code-flow auto` 时，它会根据当前环境自动选择上下文隔离方式：

| 运行环境 | `auto` 模式执行策略 | 上下文隔离 | 使用建议 |
|---|---|---|---|
| **Orca**（已装 `orchestration`） | 当前会话作为 Coordinator，通过 Orca Run/Task 为每张 Ticket 分配独立 `git worktree` 和干净 Worker；Ticket #1 串行合并，后续无依赖 Ticket 可并行 | 独立进程 + 独立 worktree | 适合多 Ticket 自动冲刺；启动前先确认 Worker 的命令审批/沙箱策略，避免静默卡住 |
| **Cursor / Antigravity / Claude Code**（支持子 Agent） | 自动降级为**每张 Ticket 派发独立 Subagent**，先串行跑通 Ticket #1，再按依赖 DAG 推进 | 独立子会话上下文 | 无需任何 Orca 组件，直接 `/spark-code-flow auto` 即可 |
| **纯单会话环境** | 自动切换为**单 Ticket 检查点模式**：每轮推进 1–2 张 Ticket，单单通过四重裁判后提交代码并更新状态，上下文变重前主动暂停并引导 `/handoff` 开新窗口继续 | 靠提交检查点 + `/handoff` 隔离 | 避免单窗口硬跑十几个任务造成后期架构漂移 |

---

## `spark-architecture-design` 四大架构铁律

S1 阶段产出包含 7 个强制章节的 `docs/ARCHITECTURE.md`，约束后续所有拆单、编码与 Review：

1. **严格单向垂直分层 + 叶子级并列工具层**
   - 垂直业务/核心层自上而下单向调用（如 `L3 -> L2 -> L1 -> L0`），禁止下层反向引用上层，禁止循环依赖。
   - 纯技术、领域无关的通用能力（如 JSON/编解码、日志、基础数学、时钟抽象）放在**并列工具层**供各垂直层共用；工具层本身必须是严格叶子节点，不可反向依赖任何垂直层。
2. **严格面向对象与按职责分文件**
   - 状态与不变式封装在 cohesive 类中，优先组合与多态而非深层继承。
   - 一类/一核心接口一文件，目录树与分层、模块一一对应，禁止堆砌 `utils.*` / `helpers.*` / `common.*` / `manager.*` 杂物文件。
3. **精妙且克制的设计模式**
   - 针对 Spec 中真实存在的变化点、状态机或扩展轴选用对应模式（`Strategy`、`State`、`Command`、`Factory`、`Decorator`、`Facade`、`Adapter` 等）消灭冗长分支。
   - 配合 `codebase-design` 防止过度封装：禁止纯参数透传的浅层空壳类，且文档内必须给出核心接口与多态骨架代码。
4. **控制反转（IoC）与回调解耦**
   - 下层需要拉取上层数据或向上层通知事件时，**由下层定义抽象回调/接口并暴露注册入口，由上层实现并在专用的装配层（Composition Root）统一注册**。
   - 登记每条回调通道的模式（Pull/Push）、签名、注册/反注册生命周期及线程与重入规则（如调用回调前释放内部锁）。

> **架构锁盘前的两道防腐化机制**：
> - **轻量 ADR + 索引表（`docs/adr/INDEX.md`）**：所有不可逆决策均落盘为约 30 行的编号 ADR，并强制写明「禁止回退的捷径（Forbidden Shortcuts）」，同时维护单页 `docs/adr/INDEX.md` 供下游 Worker 一次扫描。
> - **4 视角工程红队评审**：锁盘前从「边界与依赖」「并发与回调死锁」「反过度设计」「可测性与 ADR 完整性」4 个对抗视角审查架构文档与 ADR（在 Orca 下由 Coordinator 派发独立只读 Worker 执行一次），消除自写自审盲区。

---

## `spark-codebase-docs` 存量项目 AI 建档能力

面向已开发的存量/遗留项目（尤其是面向对象与多宏/多线程项目），解决“新会话反复全库扫代码、试错编译命令、误踩历史雷区”的 Token 与效率损耗。采用**两级懒加载 + 符号锚定（禁止行号）+ 版本戳增量更新**，按优先级产出 4 份高密度文档：

1. **L0 常驻入口（`AGENTS.md` / `CLAUDE.md`，≤ ~120 行）**：构建/多宏/验证速查命令矩阵、全局红线与 L1 文档路由表。
2. **功能与类索引（`docs/ai/FEATURE-INDEX.md`）**：`功能/入口 → 核心类与文件 → 关键方法` 映射、OOP 高频改动配方（改 A 必须同步检查 B）与宏/配置开关表。
3. **历史决策与排雷（`docs/ai/CONSTRAINTS-AND-TRAPS.md`）**：技术选型背景、禁改特殊处理、对象生命周期与并发锁边界、废弃/易混淆文件清单；代码无法证明的历史背景一律标 `[TBD - 待人工补充]`，禁止脑补。
4. **现状架构图谱（`docs/ai/ARCHITECTURE-MAP.md`）**：如实反映当前代码（As-Is）的整体分层图与核心功能/数据流 Mermaid 图。

**常用触发方式**：
- `/spark-codebase-docs bootstrap` — 首次接盘老项目，分阶段预算扫描并建档（不会盲读全库函数体）。
- `/spark-codebase-docs update` — 对比 `Synced-At` 版本戳（Git 取短 SHA，SVN 优先 `svnversion` 取最大修订号）与 `git diff` / `svn diff --summarize -r <rev>:BASE` + `svn status`，仅增量刷新变动模块的文档；SVN 离线时退化为仅查 `svn status` 或改用 `module <路径>`。
- `/spark-codebase-docs module <路径>` — 大型仓库按子系统逐块深挖建档。

---

## 自动化质量护栏：机械裁判与熔断机制

### 1. Ticket #1 底座强卡点（未通过禁止启动 Ticket #2）
1. 搭建符合 `docs/ARCHITECTURE.md` 的最小可运行骨架（Walking Skeleton）与 Composition Root；
2. 落地自动依赖边界检查（如编译器/CMake target 可见性、ESLint import 规则 / `dependency-cruiser`、Python `import-linter`、Rust crate 边界、Go `internal/` 等），越层或循环依赖直接非零退出；
3. 运行 `/create-verification-skill` 生成项目专属运行时验证 Skill，并完成一次真实端到端运行验证。

### 2. 单 Ticket 四重机械裁判（每单完成前必须全过）
1. **单测全绿**：按 `/implement` → `/tdd` 完成行为驱动测试；
2. **反弱化测试审计**：禁止删除已有测试/断言、加 `skip`/`xfail`、放宽校验或 mock 掉被测核心逻辑来凑绿灯；
3. **架构、ADR 与静态检查通过**：依赖边界检查、类型检查与 Linter 均退出 0，且每次改动前必读 `docs/adr/INDEX.md`，遵守所有 `Accepted` ADR；
4. **运行时取证**：运行项目专属验证 Skill，产出真实可观测的运行证据（日志、命令输出或截图）。

### 3. 非阻塞决策与 3 次失败熔断
- **局部可逆决策不卡人**：命名、内部辅助结构等小细节按架构文档选最优方案推进，并汇总到最终验收报告的 `Assumptions Made` 列表供人工快速审阅。
- **强制熔断（Circuit Breaker）**：命中以下任一条件立即停止受影响 Ticket 并写入 `BLOCKED.md`（记录报错命令、3 轮排查假设与待选方案）：
  - 同一 Ticket 经 3 轮修复（含 `/diagnosing-bugs`）仍未通过检验；
  - **Spec / 架构 / ADR 硬冲突**：任何 Worker 不得为了跑绿测试而静默推翻 `Accepted` ADR；遇阻立即熔断写入 `BLOCKED.md` 并给出替代 ADR 方案交人工拍板；
  - 缺少外部凭证、需要不可逆破坏性操作或外部付费调用；
  - 检测到弱化测试或绕过边界检查的企图。

---

## 典型实战示例

### 场景 1：从 0 到 1 启动新项目（推荐半自动节奏）
1. 新建空仓库并开会话 A，输入 `/spark-code-flow 我想做一个支持插件扩展的本地视频转码 CLI`，经 `grill-with-docs` 对齐后在同一会话跑完 `/to-spec`。
2. 开干净新会话 B，输入 `/spark-code-flow auto`。
3. Agent 产出 `docs/ARCHITECTURE.md` 后自动暂停；花 5 分钟核对分层矩阵、设计模式与回调注册表，回复“确认继续”。
4. 流水线自动拆单、先打通 Ticket #1 底座与验证 Skill，再逐单开发测试并交付最终验收报告。

### 场景 2：项目交付后修 Bug 或加需求
开新会话直接说明目标，例如：
```text
/spark-code-flow 并发导出时偶发空指针崩溃，帮我定位并修复
```
路由会自动识别为 **S4a** 并走 `diagnosing-bugs` → `tdd` → `code-review` → 项目验证 Skill → `correct` 闭环；若是新需求，会根据改动半径分流至 S4b（快车道）或 S4c（重入外循环），拿不准时会先列选项问你。

### 场景 3：随时查阅帮助
```text
/spark-code-flow help
/spark-code-flow help auto
/spark-code-flow help spark-architecture-design
```

---

## 常见问题（FAQ）

**Q1：如果不是严格面向对象的项目（如函数式风格、前端组件或轻脚本），能用这套流程吗？**
可以。`spark-code-flow` 的状态机、机械裁判与上下文卫生规则与编程范式无关，按团队习惯调整 `spark-architecture-design/SKILL.md` 中的 OOP 与设计模式约束即可。

**Q2：如果上游 Matt Pocock 或 P-Stack 更新了 Skill，怎么同步？**
本仓库打包的 20 个社区 Skill 为经过联调验证的快照版本。你可以随时通过 `npx skills@latest add mattpocock/skills` 或从 `cursor/plugins` 拉取最新单品覆盖对应目录（注意不要误覆盖 `spark-code-flow` / `spark-architecture-design` / `spark-codebase-docs`，也不要同时放两份 `tdd`）。

**Q3：为什么 `spark-code-flow/` 目录下的 `README.md` 不要一起复制进 `.claude/skills/`？**
大多数 Agent 工具按 `<skills_dir>/<skill_name>/SKILL.md` 扫描技能，虽然根目录多余的 `README.md` 通常会被忽略，但用上面提供的“仅复制子目录”命令保持目标目录整洁更稳妥。

---

## 上游归属与开源协议

本目录整合了自建 Skill 与以下开源项目的社区 Skill，特此致谢并保留原归属：

- **自建 Skill（`spark-code-flow`、`spark-architecture-design`、`spark-codebase-docs` 及本文档）**：采用 [MIT](../LICENSE) 协议开源。
- **Matt Pocock 系列（17 个 Skill）**：源自 [mattpocock/skills](https://github.com/mattpocock/skills)，遵循原仓库开源协议。
- **Lauren Tan / @poteto P-Stack 系列（3 个 Skill：`create-verification-skill`、`maintain-verification-skill`、`correct`）**：源自 [cursor/plugins (`pstack`)](https://github.com/cursor/plugins)，遵循原仓库开源协议。
- **Orca 编排适配（可选运行时依赖）**：参考 [stablyai/orca](https://github.com/stablyai/orca)。
