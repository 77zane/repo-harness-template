# AGENTS.md

面向 AI 编程 Agent 的常驻操作协议。本文件只放**按需路由与不可违背红线**；机制明细归口对应活文档（`One home per fact`）。

## 路由地图（按需查阅）

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 全局架构、共享底座、业务承重墙与源码锚点（改动业务行为前必读）。
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — 完整命令表、现行门禁明细、`provisional` 暂行标记写法、CI 流水线、按痛点新增护栏流程与私有隔离（排查门禁报错、打暂行标记或改动 CI/护栏时查阅）。
- `src/domains/<name>/contract.md` — 相互隔离的业务域契约（修改对应业务域源码前必读）。
- [.agents/skills/pre-pr-check/SKILL.md](.agents/skills/pre-pr-check/SKILL.md) — 高风险改动提交前核对与独立只读 Review 维度（高风险改动提交前按需加载）。
- 忽略生成与本机目录：`node_modules/`、`dist/`、`coverage/`、`.scratch/`。

## 验证口令

迭代时跑最小相关检查（如 `npm run check:quick`），交付前必须在最后一次改动后实跑 **`npm run check`** 确认通过（与 CI 同源；**未经最后一次改动后实跑，严禁宣称通过**）。其余命令与门禁细则见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 不可违背的红线

1. **严格架构边界与防御编码**：遵守 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 的域隔离与底座隔离规则，严禁空 `catch {}` 及无理由超大文件（由 `check:boundaries` 拦截）。
2. **禁止制造兼容债**：优先收束到单一实现路径。除非受外部契约强制约束，否则禁止留下 legacy shim、双轨兜底分支、注释掉的旧代码或无消费者的空抽象。
3. **测试钉住外部可观测边界**：用户/协议可见行为必须通过真实装配入口测（`tests/boundary/`），不得只测孤立底层类；新增或改动 `scripts/` 门禁或文档锚点时，同步在 `tests/architecture/` 补反例自测。修 Bug 必先**证伪红灯**。
4. **注释只写就近 `Why`**：在反直觉常量、顺序约束或不变量旁写 1–2 行原因；禁止写历史流水账或复述代码。
5. **活文档同轮同步 & 痛点驱动演进**：改动架构、接口、行为或工程护栏时同轮更新对应活文档（`ARCHITECTURE.md`、`DEVELOPMENT.md` 或域 `contract.md`）；**不为假设性错误提前堆砌预防检查或 Hook**——只有遇到真实 Bug 或复发痛点时，才沉淀进活文档、关键处 `Why` 注释、边界回归测试，或按 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) 流程定向长出最小门禁/Hook。
6. **高风险 Review 须人工确认**：高风险改动先提醒用户，**禁止自动启动**独立只读 Review，须等人工明确确认后再执行（触发范围与审查维度见 [pre-pr-check/SKILL.md](.agents/skills/pre-pr-check/SKILL.md)）。
7. **3 次失败止损**：同一根因连改 3 次仍失败立刻停手上浮事实与卡点，不继续盲目试错。

## 文档写作与预算维护

- **活文档纪律**：只写当前已生效事实（临时权宜做法须打 `provisional` 标记注明日期与理由，格式见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)，勿混入核心红线）；禁止跨文档重复陈述规则（改用相对链接），不留 `WIP/TODO`、流水账或通用语言教程；相对链接与源码锚点由门禁自动校验。
- **文档预算与准入**：本文件、`docs/ARCHITECTURE.md` 与 `docs/DEVELOPMENT.md` 均受 [scripts/doc-budgets.manifest.json](scripts/doc-budgets.manifest.json) 硬预算保护。新增 CI/门禁的完整说明默认归口 `docs/DEVELOPMENT.md`，不往本文件堆砌；本文件仅保留 AI 动手前必须提前知道的全局底线与触发开关，遇高成本踩坑或反复纠正时在汇报结尾主动建议是否沉淀为门禁或入口规则（未经确认不擅自扩写本文件），任一文档超限时优先精简、下沉或按专题拆分为更细文档。
