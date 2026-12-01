# AGENTS.md

面向 AI 编程 Agent 的极简操作指南。本文件**只做路由地图与硬边界**；详细机制归口到对应活文档（`One home per fact`）。

## 路由地图

按改动范围按需查阅对应活文档，避免盲改：

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 全局架构、共享底座、承重墙红线与源码锚点；改动业务行为前必读。
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — 运行方式、质量门禁明细、三层测试、Hook 拦截规则、CI 流水线与本地隔离边界（人机共读）。
- `src/foundation/` — 跨领域共享底座（契约见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)）。
- `src/domains/<name>/` — 相互隔离的业务域；修改前先读该目录 `contract.md`。
- `src/app/` — 真实装配入口，组合各业务域并对外暴露公共边界。
- [.agents/skills/pre-pr-check/SKILL.md](.agents/skills/pre-pr-check/SKILL.md) — 高风险改动提交前核对、防复发检查与独立只读 Review 维度（按需加载）。
- 忽略生成/本地目录：`node_modules/`、`dist/`、`coverage/`、`.scratch/`。

## 常用验证命令

```bash
npm run check         # 全量标准门禁（共 8 项，与 CI 跑完全同一套检查）
npm run check:quick   # 快速反馈环：静态边界 + 测试反模式 + 文件卫生 + 单元测试
npm run check:docs    # 文档预算、本地断链与领域契约触碰提醒
npm run test:boundary # REAL-composition 真实装配输出边界测试
npm run fix:hygiene   # 自动修复缺失尾换行与混用换行符
```

迭代时先跑最小相关命令，交付前必须跑全量 `npm run check`。**未经最后一次改动后实跑，严禁宣称检查通过。**

## 不可违背的红线

1. **严格架构边界与防御编码**：遵守 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 的域隔离与底座隔离规则，严禁空 `catch {}` 及无理由超大文件（由 `check:boundaries` 拦截）。
2. **禁止制造兼容债**：优先收束到单一实现路径。除非受外部契约强制约束，否则禁止留下 legacy shim、双轨兜底分支、注释掉的旧代码或无消费者的空抽象。
3. **测试钉住外部可观测边界**：用户/协议可见行为必须通过真实装配入口测（`tests/boundary/`），不得只测孤立底层类；新增或改动 `scripts/` 门禁、Hook 或文档锚点时，同步在 `tests/architecture/` 补反例自测。修 Bug 必先**证伪红灯**。
4. **注释只写就近 `Why`**：在反直觉常量、顺序约束或不变量旁写 1–2 行原因；禁止写历史流水账或复述代码。
5. **活文档同轮同步 & 防复发沉淀**：改动架构、接口、行为或工程护栏时同轮更新对应活文档（`ARCHITECTURE.md`、`DEVELOPMENT.md` 或域 `contract.md`）；修完真实 Bug 时，将防复发直接沉淀进活文档、关键处 `Why` 注释及边界测试或静态门禁，不堆进根入口、不写只写不读的历史流水账（核对要点见 `pre-pr-check` skill）。
6. **高风险改动必过独立只读 Review**：触发范围与审查维度见 [pre-pr-check/SKILL.md](.agents/skills/pre-pr-check/SKILL.md)。
7. **3 次失败止损 & Git 安全**：同一根因连改 3 次仍失败立刻停手上浮；未经用户同轮明确指令，严禁执行 `git commit`、`git push`、`rm -rf` 或 `--no-verify`（高危命令与受保护路径同时受 `.agents/hooks.json` 绊线拦截，细则见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)）。

## 文档写作与预算维护

- **活文档纪律**：只写当前已生效事实（临时权宜做法如实标明“当前暂行及原因”，勿混入不可违背红线或核心不变量）；禁止跨文档重复陈述规则（改用相对链接），不留 `WIP/TODO`、流水账或通用语言教程；相对链接与源码锚点由门禁自动校验。
- **常驻预算约束**：本文件与 `docs/ARCHITECTURE.md` 受 [scripts/doc-budgets.manifest.json](scripts/doc-budgets.manifest.json) 硬预算保护（`npm run check:budgets`）。根入口只保留高频全局底线，细节下沉到对应活文档，超限时优先下沉或精简，避免常驻上下文膨胀。
