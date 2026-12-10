# 工程护栏与开发手册（命令 / 门禁 / CI / 按痛点演进）

> 面向人类与 AI 共读的工程机制手册（项目简介见 [README.md](../README.md)；业务架构与红线见 [ARCHITECTURE.md](ARCHITECTURE.md)）。

## 1. 验证分层与常用命令

- **开发迭代默认快检（自动）**：每轮改完自动跑 `npm run check:quick` 及本次直接相关的定向测试，保持秒级反馈。
- **提交/推送前全量验收（人工确认）**：`npm run check`（与 CI 同源执行全量门禁与全量回归）；中大型项目耗时较长，默认提交/推送前经人工确认后执行（极小且秒级跑完的项目也可按需直接跑）。

| 命令 | 适用场景 | 执行内容 |
| :--- | :--- | :--- |
| `npm run check:quick` | 本地高频迭代 | 架构边界检查 + 单元测试 |
| ─── | ─── | ─── |
| `npm run test:boundary` | 改装配入口或回放/配额行为 | `tests/boundary/` 真实装配边界测试 |
| ─── | ─── | ─── |
| `npm run test` / `test:unit` / `test:arch` | 跑全层或单层测试 | 全部三层测试，或单独跑单测 / 架构门禁自测 |
| ─── | ─── | ─── |
| `npm run check:budgets`（加 `-- --list` 看占用） | 核对核心文档预算 | 校验受管核心文档词字数与 LF 字节上限 |
| ─── | ─── | ─── |
| `npm run check:links` / `check:boundaries` / `check:provisional` | 单项静态门禁排查 | 分别校验相对断链、源码边界与暂行标记 |
| ─── | ─── | ─── |
| `npm run check` | 提交前确认验收与 CI | 依次执行全部 5 项阻塞门禁（与 CI 同源） |

## 2. 质量门禁与测试分层

本地与 CI 统一经 [scripts/run-gates.mjs](../scripts/run-gates.mjs) 调度（`--mode quick|check`、`--test <layers>`），动态发现各测试层 `*.test.mjs`，任意测试层为空直接报红。

### 5 项阻塞门禁（`npm run check`）

| 门禁 | 脚本 / 入口 | 检查内容 | 失败处理 / 豁免 |
| :--- | :--- | :--- | :--- |
| `doc-budgets` | [verify-doc-budgets.mjs](../scripts/verify-doc-budgets.mjs) | 按 [doc-budgets.manifest.json](../scripts/doc-budgets.manifest.json) 校验核心文档词字数与 LF 字节上限 | 精简、下沉细节或按专题拆文档 |
| ─── | ─── | ─── | ─── |
| `md-links` | [verify-md-links.mjs](../scripts/verify-md-links.mjs) | 校验受管 Markdown 相对链接存在且 URL 编码合法（跳过代码块与外部 URI） | 修正失效路径或补齐目标文件 |
| ─── | ─── | ─── | ─── |
| `boundaries` | [check-boundaries.mjs](../scripts/check-boundaries.mjs) | 扫描 `src/`：禁域间/反向导入、禁空 `catch {}`、单文件上限 500 行 | 调整依赖或拆分；确需超限加 `// harness-allow(file-size-cap): <原因>` |
| ─── | ─── | ─── | ─── |
| `provisional` | [check-provisional.mjs](../scripts/check-provisional.mjs) | 扫描受管文本的暂行标记，拦截超期、缺 `since`/理由或非法参数（写法见下） | 转正/移除、重确认 `since`，或改 `long-term` 带理由 |
| ─── | ─── | ─── | ─── |
| `tests` | `node --test` | 运行全部三层测试（`unit` + `boundary` + `architecture`）；汇总行写出跳过的用例数（只提示、不阻塞） | 修复实现或同步修正测试预期；有跳过的查明原因并补跑 |

### 三层测试职责

- **单元测试（`tests/unit/`）**：覆盖 `src/foundation/` 与独立业务服务的纯逻辑与参数校验，毫秒级完成。
- **真实装配边界测试（`tests/boundary/`）**：直调 `createApp()` 验证用户/协议可见行为，拦截底层单测抓不到的上层截断或绕过。
- **架构与门禁自测（`tests/architecture/`）**：校验关键文档入口与源码锚点存在，并对全部静态门禁做正反例自测。

### 暂行决策标记（`provisional`）

代码注释或文档散文均可写（文档示例须放代码围栏或行内代码内）：

```js
// provisional(since=2026-12-01): 等上游库修复 X，暂用轮询（默认 15 天到期）
// provisional(since=2026-12-01, ttl=30): 自定义 30 天窗口
// provisional(long-term): ETA 未知的长期暂行，必须带理由
```

- **必填与复查**：`since=YYYY-MM-DD` 与冒号后理由缺一即红；对应 [pending-alignment.md](pending-alignment.md)「待对齐」条目时理由写明编号。到期变红后向用户报告，由用户决定转正、移除或延期，agent 不自行改 `since`。
- **局限与豁免**：按墙钟日期判定（属工程提醒而非安全边界）；仅 `tests/architecture/` 反例行允许 `// harness-fixture` 豁免。

## 3. 按真实痛点演进护栏

不预装假设性防呆（如常规 Git/删除拦截 Hook），换行符交由 [.gitattributes](../.gitattributes)，语言级检查优先接入原生工具链。仅当真实 Bug 或复发痛点靠口头约定守不住时，按以下 3 条演进：

1. **落最轻一层**：边界测试（`tests/boundary/`）能挡住的不写新脚本；跨文件结构约束沉淀为静态门禁接入 `scripts/run-gates.mjs`；仅必须**事前实时阻断**的高危操作才按当前 Agent 运行时加最小 Hook。
2. **必补反例自测**：新增门禁/Hook 均在 `tests/architecture/` 补正反例自测（运行时 Hook 另须真机实测拦截与放行各一次）。
3. **文档不污染入口**：新增门禁/Hook/CI 细则默认只记入本文件；仅当 AI 写代码前不知即会白做工时，再经人工确认在 [AGENTS.md](../AGENTS.md) 补 1 句触发提醒。

## 4. CI 流水线

配置见 [.github/workflows/ci.yml](../.github/workflows/ci.yml)：监听 `main` 的 `push` 与所有 `pull_request`，最小权限 `contents: read`，在 `ubuntu-latest` / `windows-latest`（Node 20，`fail-fast: false`）同源执行 `npm run check`。

## 5. 按需 Skill 与共享/私有边界

- **提交前核对 Skill**：[.agents/skills/pre-pr-check/SKILL.md](../.agents/skills/pre-pr-check/SKILL.md) 提供提交/推送前双项人工确认清单（全量门禁与回归 + 高风险/大变更双维度只读 Review），并支持按审查方向渐进式沉淀 `references/<topic>.md`（漏报检查点与已裁决误报豁免）。
- **入库共享**：文档（`README.md`、`AGENTS.md`、`docs/`、`contract.md`）、`.agents/` 无密钥配置、`scripts/`、`tests/`、`.github/workflows/ci.yml`、`.gitattributes`。
- **本机私有（见 [.gitignore](../.gitignore)，严禁入库）**：本地覆盖与临时草稿（`AGENTS.override.md`、`*.local.*`、`.scratch/`）、真实 `.env*`、构建/日志产物；个人偏好留开发机全局配置。
