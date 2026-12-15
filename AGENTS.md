# AGENTS.md

面向 AI 编程 Agent 的常驻操作协议。本文件只放**按需路由、作业流程与硬红线**；机制明细归口对应活文档（`One home per fact`）。

## 路由地图（按需查阅）

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 全局架构、共享底座、承重墙红线与源码锚点（改动业务前必读）。
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — 命令表、现行门禁、`provisional` 写法、CI、按痛点演进流程与私有隔离（排查门禁、打暂行标记或改护栏/CI 时查阅）。
- [docs/pending-alignment.md](docs/pending-alignment.md) — 待对齐：已定、代码未跟上的方向（开工前必读）。
- `src/domains/<name>/contract.md` — 各业务域契约（修改对应域源码前必读）。
- [.agents/skills/pre-pr-check/SKILL.md](.agents/skills/pre-pr-check/SKILL.md) — 提交/推送前双项确认、独立只读 Review 维度与按方向渐进式沉淀（提交/推送前按需加载）。
- [.agents/skills/harness-review/SKILL.md](.agents/skills/harness-review/SKILL.md) — Harness 三角度独立验收（改了 `AGENTS.md`、核心文档、`scripts/`、Hook 或 CI 后按需加载）。
- 忽略生成与本机目录：`node_modules/`、`dist/`、`coverage/`、`.scratch/`。

## 默认作业流程

1. **先读路由、先定文档（Doc-First）**：动手前按路由读架构与域契约；需求模糊、跨多域或需改既有承重墙/契约时先对齐方案。凡涉及架构、契约、护栏或重要决策，**先原地更新对应活文档再编码**（一次性草稿放对话或 `.scratch/`）；纯内部重构且契约未变可直接开发。
2. **TDD 开发 + 快检闭环**：默认 **TDD**（开发与修 Bug 均先写红灯测试再实现转绿，对外行为钉在 `tests/boundary/`）；`Why` 注释随代码就近同写；实现微调时即时回校文档。每轮改完**自动跑最小相关快检**（如 `npm run check:quick` + 相关测试），同根因连败 3 次停手上浮。
3. **如实阶段汇报**：写清改动内容、实跑过的快检命令与结果，以及未跑全量门禁/全量回归等未覆盖范围（**未经最后一次改动后实跑，严禁宣称通过**）。
4. **提交/推送前人工确认收口**：不自动跑慢活、不自动启动 Review；提交/推送前向用户显式确认是否执行：① **全量门禁与全量回归**（`npm run check`）；② **独立只读 Review**（触及架构/契约/底座/装配/护栏/CI/并发安全或大变更时提示，覆盖业务+工程双维度，详见 [pre-pr-check/SKILL.md](.agents/skills/pre-pr-check/SKILL.md)）。

## 硬红线

1. **架构边界与防御编码**：遵守 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 域与底座隔离，严禁空 `catch {}` 及无理由超 500 行文件（`check:boundaries` 拦截）。
2. **禁制造兼容债**：收束到单一路径；除非受外部契约强约束，禁留 legacy shim、双轨兜底、注释旧代码或空抽象。
3. **真实边界测试与门禁自测**：用户/协议可见行为必须通过真实装配入口测（`tests/boundary/`），不得只测底层类；新增或改动 `scripts/` 门禁或文档锚点时，同步在 `tests/architecture/` 补反例自测。
4. **注释只写就近 `Why`**：在反直觉常量、顺序约束或不变量旁写 1–2 行原因；禁写历史流水账或复述代码。
5. **提交纪律**：先交人工验收，收到明确指示后再 `git commit` / `git push`；commit 标题与正文、PR 描述、tag 说明一律用中文（不加 `feat:` 等英文类型前缀），写清改动原因。
6. **痛点驱动演进**：不为假设性错误提前堆砌检查或 Hook；仅遇真实 Bug 或复发痛点时才沉淀：能机械判定的一律沉淀为边界测试或按 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) 定向长出最小门禁/Hook（文档提醒不算防复发），无法机械化的才写进活文档或 `Why` 注释。

## 文档纪律与沉淀

- **活文档与未开工决策切清**：入库活文档只留已生效事实与已拍板方向（写清方向与现状，不虚报已开发完；权宜做法打 `provisional` 标记，格式见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)）；不跨文档重复、不留 `WIP/TODO` 或流水账。已定但代码未跟上的方向经确认后进 [docs/pending-alignment.md](docs/pending-alignment.md)「待对齐」（全仓唯一允许文档与代码不一致处，代码落地即删条目）；**不另存实施待办清单**，条目只写方向与关键取舍，开工时按条目与当时代码现场出方案。
- **预算与沉淀分流**：核心文档受 [doc-budgets.manifest.json](scripts/doc-budgets.manifest.json) 硬预算保护，新增门禁/CI 细则默认归口 `docs/DEVELOPMENT.md`；超限优先精简或拆分。遇高成本踩坑或 Review 裁决后需改**主 Harness**（本文件、核心活文档、门禁/Hook）时，**先提议确认再改、改后复核**；属 Review 方向性校准的按 [pre-pr-check/SKILL.md](.agents/skills/pre-pr-check/SKILL.md) 先写后报。
