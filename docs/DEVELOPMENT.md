# 工程护栏与开发手册（命令 / 门禁 / CI / 按痛点演进）

> 面向**人类开发者与 AI Agent 共读**的工程机制手册，集中说明全部验证命令、质量门禁、测试分层、CI 流水线、共享/私有边界，以及**“按真实痛点慢慢长出新护栏”**的演进流程（项目简介与快速运行见 [README.md](../README.md)；业务架构与承重墙红线见 [ARCHITECTURE.md](ARCHITECTURE.md)）。

## 1. 常用验证命令

| 命令 | 适用场景 | 执行内容 |
| :--- | :--- | :--- |
| `npm run check:quick` | 本地高频迭代 | 架构边界检查 + 单元测试 |
| ─── | ─── | ─── |
| `npm run test:boundary` | 改动核心装配或回放/配额行为 | 运行 `tests/boundary/` 真实装配输出边界测试 |
| ─── | ─── | ─── |
| `npm run test` / `test:unit` / `test:arch` | 按需跑全层或单层测试 | 运行全部三层测试，或分别运行单元测试 / 文档锚点与门禁反例自测 |
| ─── | ─── | ─── |
| `npm run check:budgets`（加 `-- --list` 看占用） | 核对核心文档预算 | 校验或列出受管核心文档（`AGENTS.md`、`docs/ARCHITECTURE.md`、`docs/DEVELOPMENT.md`）当前词字数与字节数 |
| ─── | ─── | ─── |
| `npm run check:links` / `check:boundaries` / `check:provisional` | 单项静态门禁排查 | 分别单独校验 Markdown 断链、源码架构边界与暂行决策标记 |
| ─── | ─── | ─── |
| `npm run check` | 交付前与 CI 最终验收 | 依次执行全部 5 项标准门禁（与 CI 完全同源） |

## 2. 质量门禁与测试分层

本地与 CI 统一通过调度器 [scripts/run-gates.mjs](../scripts/run-gates.mjs) 执行（支持 `--mode quick|check` 与 `--test <layers>`）。调度器动态发现每个测试层下的 `*.test.mjs`，并在任意测试层为空时直接报错，防止测试目录被误删后静默通过。

### 全量门禁清单（`npm run check`）

本示例只保留**靠口头遵守守不住、有明确设计价值的 5 项阻塞门禁**：

| 门禁 | 脚本 / 入口 | 具体检查内容 | 失败时处理或豁免 |
| :--- | :--- | :--- | :--- |
| `doc-budgets` | [verify-doc-budgets.mjs](../scripts/verify-doc-budgets.mjs) | 按 [doc-budgets.manifest.json](../scripts/doc-budgets.manifest.json) 校验核心文档（含本文件）的中英混合词字数与 LF 字节上限 | 精简或下沉细节；本文件超限时按专题拆分为更细文档（如 `docs/<topic>.md`），防止单文件膨胀 |
| ─── | ─── | ─── | ─── |
| `md-links` | [verify-md-links.mjs](../scripts/verify-md-links.mjs) | 校验全部受管/未忽略 Markdown 的本地相对链接存在且 URL 编码合法（自动跳过代码块与外部 URI） | 修正失效相对路径或补齐目标文件 |
| ─── | ─── | ─── | ─── |
| `boundaries` | [check-boundaries.mjs](../scripts/check-boundaries.mjs) | 扫描 `src/`：禁止业务域互相导入或反向导入 `src/app/`、禁止 `src/foundation/` 反向依赖上层、禁止空 `catch {}`、单文件上限 500 行 | 调整依赖方向或拆分文件；确需超 500 行时添加 `// harness-allow(file-size-cap): <原因>` |
| ─── | ─── | ─── | ─── |
| `provisional` | [check-provisional.mjs](../scripts/check-provisional.mjs) | 扫描受管/未忽略文本文件的 `provisional` 暂行标记：`since + 默认 15 天` 到期未处理、缺 `since`/理由、非法日期或 `ttl` 均报红；`long-term` 带理由豁免 | 转正/移除暂行做法，或把 `since` 重确认为当日；长期暂行改用 `long-term` 并写明理由 |
| ─── | ─── | ─── | ─── |
| `tests` | `node --test` | 运行全部三层测试（`unit` + `boundary` + `architecture`） | 修复源码实现或同步修正测试预期 |

### 三层测试职责

- **单元测试（`tests/unit/`）**：覆盖 `src/foundation/` 与独立业务服务的纯逻辑、参数校验与数据结构边界，零外部依赖、毫秒级完成。
- **真实装配边界测试（`tests/boundary/`）**：直接通过对外入口 `createApp()` 验证用户与协议可见行为（如 4 MiB 无损冷回放、增量截断标记、跨租户隔离与配额回收），拦截底层单测无法捕获的上层截断或绕过。
- **架构与门禁自测（`tests/architecture/`）**：校验关键文档入口、门禁清单与源码锚点真实存在，并对全部静态门禁做正反例自测，确保每条门禁既真的会拦、也不误杀正常代码。

### 暂行决策防残留（`provisional`）

[check-provisional.mjs](../scripts/check-provisional.mjs) 把“临时破例不能永久残留”落成确定性门禁：就近写一行 `provisional` 标记，按 `since + 默认 15 天` 计算到期，超期未处理即报红（`npm run check:provisional` 可单独跑）。

标记格式（代码注释或文档散文均可；**文档里的格式示例须放代码围栏或行内代码内**，扫描时会被剔除）：

```js
// provisional(since=2026-12-01): 等上游库修复 X，暂用轮询
// provisional(since=2026-12-01, ttl=30): 自定义 30 天窗口
// provisional(long-term): ETA 未知的长期暂行，必须带理由
```

- **必填**：`since=YYYY-MM-DD`（决策当日）与冒号后的理由，缺任一即红；`ttl=N` 可选，覆盖默认 15 天。
- **到期处理**：转正为正式不变量、移除暂行做法，或把 `since` 重确认为当日——这个改动动作本身就是定期复查。
- **长期豁免**：`long-term` 跳过到期检查，但必须带理由，避免无期限静默残留。
- **已知局限**：到期按墙钟日期判定，时间流逝会让无关提交触发红灯（这是防残留的本意）；仅 `tests/architecture/` 的反例测试行允许 `// harness-fixture` 豁免；属提醒级工程门禁而非安全边界。

## 3. 按真实痛点演进护栏（拒绝一开始过度设计）

**为什么本示例默认不预装 Hook 和更多预防脚本？**
- 现代 AI 对常规 Git 操作、危险删除与文件基本格式已有足够判断力；起步阶段预装大量假设性防御（如拦截 `git push --force` / `rm -rf` 的 `PreToolUse` Hook、文件换行扫描、测试正则扫描或非阻塞 Git diff 提醒），会在任何真实问题发生前就引入额外心智负担，并让每次工具调用和每轮验证都变慢。
- 换行符统一直接交给零运行时开销的 [.gitattributes](../.gitattributes)；语言级格式、类型与死代码检查在真实项目中优先接入成熟原生工具链。

**后续遇到真实问题时，按以下 4 步让护栏自然长出来：**
1. **真实痛点触发**：只在真实发生过 Bug、事故或跨会话复发失误，且仅靠口头约定或现有测试守不住时才新增防护。
2. **落在最轻、最准的一层**：
   - 能通过真实外部边界测试（`tests/boundary/`）证伪红灯解决的，不单独写脚本；
   - 属于跨文件结构性约束、需要机械限制的（像文档字数预算、架构依赖隔离、暂行决策到期），沉淀为快速、无副作用的静态门禁接入 `scripts/run-gates.mjs`；
   - 只有必须**事前实时阻断**的高危场景（例如锁死只读目录、禁止误触特定生产脚本），才按当前 Agent 运行时协议新增一条最小 `PreToolUse` Hook。
3. **补反例自测（与必要的真机冒烟）**：任何新增门禁或 Hook 都在 `tests/architecture/` 补正反例测试证明其真能拦截且不误杀；若新增了运行时 Hook，接入真实 Agent 后先人工验证一次正向拦截、再验证一次正常放行。
4. **同步文档（不污染常驻入口）**：新增 CI、门禁或 Hook 的完整说明**默认只记入本文件**；只有当某条新规则属于“AI 写代码前不提前知道就会白做工或不会主动触发”的高频约束时，才在 [AGENTS.md](../AGENTS.md) 补 1 句触发提醒并指向本文件。

## 4. CI 流水线说明

配置文件：[.github/workflows/ci.yml](../.github/workflows/ci.yml)。

- **触发时机**：推送到 `main` 分支（`push`）或任意 `pull_request`。
- **运行矩阵与权限**：仅授予最小只读权限 `contents: read`；矩阵覆盖 `ubuntu-latest` 与 `windows-latest`（Node 20，`fail-fast: false`，一次性暴露双平台路径与行为差异）。
- **本地与 CI 同源**：流水线直接执行 `npm run check`，不维护独立于本地的额外检查逻辑。

## 5. 按需 Skill 与共享/私有边界

- **提交前核对 Skill**：[.agents/skills/pre-pr-check/SKILL.md](../.agents/skills/pre-pr-check/SKILL.md) 在准备提交 PR 或完成高风险改动（涉及核心架构、业务契约、工程护栏/CI 或其他高风险逻辑）时按需加载，提供门禁复跑、按痛点沉淀防复发与独立只读 Review 维度（完整触发范围以该 Skill 为准）。
- **团队共享（入库）**：`README.md`、`AGENTS.md`、`docs/`、`src/domains/*/contract.md`、`.agents/`（项目 Skill 及未来按需新增的无密钥 Hook）、`scripts/`、`tests/`、`.github/workflows/ci.yml`、`.gitattributes`。
- **本机私有与临时产物（见 [.gitignore](../.gitignore)，严禁入库）**：`AGENTS.override.md`、`*.local.md`、`*.local.json`、`HANDOFF.md`、`.scratch/`、真实 `.env` / `.env.*`（`.env.example` 除外）以及构建与日志目录（`node_modules/`、`dist/`、`coverage/`、`*.log`）。跨项目个人偏好留在各自开发机的用户全局配置中。
