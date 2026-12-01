# 开发运行与工程护栏说明（门禁 / Hook / CI）

> 面向**人类开发者与 AI Agent 共读**的现行运行手册，集中说明本项目的运行方式、质量门禁、测试分层、Agent 安全 Hook、CI 流水线及共享/私有边界（只记录当前已生效配置；业务架构与承重墙红线见 [ARCHITECTURE.md](ARCHITECTURE.md)）。

## 1. 环境要求与项目运行

- **运行环境**：Node.js `>= 20`（零第三方依赖，克隆后无需执行 `npm install`）。
- **示例服务运行方式**：本仓示例为无头会话服务模块，真实装配入口为 [`createApp()`](../src/app/server.mjs)。你可以直接跑 `npm run test:boundary` 查看完整端到端行为，或在 Node ESM 中直接调用：

```js
import { createApp } from './src/app/server.mjs';

const app = createApp(); // 默认：单会话保留 4 MiB 历史、单租户上限 8 个活跃会话
app.openSession('tenant-a', 'sess-1');
app.appendOutput('tenant-a', 'sess-1', 'hello replay\n');

const snap = app.handleAttach('tenant-a', 'sess-1'); // 冷挂载全量无损回放
console.log(Buffer.from(snap.data).toString('utf8'), snap.latestSeq, snap.truncated);

app.closeSession('tenant-a', 'sess-1'); // 同步释放租户配额与回放缓冲
```

### 常用开发与验证命令

| 命令 | 适用场景 | 执行内容 |
| :--- | :--- | :--- |
| `npm run check:quick` | 本地高频迭代 | 架构边界 + 测试反模式 + 文件卫生（只读）+ 单元测试 |
| ─── | ─── | ─── |
| `npm run check:docs` | 改动文档或业务契约后 | 常驻文档硬预算 + Markdown 相对断链 + 领域契约触碰提醒 |
| ─── | ─── | ─── |
| `npm run test:boundary` | 改动核心装配或回放/配额行为 | 运行 `tests/boundary/` 真实装配输出边界测试 |
| ─── | ─── | ─── |
| `npm run test:unit` / `npm run test:arch` | 针对性排查底层或门禁问题 | 分别运行单元测试或文档锚点/门禁/Hook 反例自测 |
| ─── | ─── | ─── |
| `npm run fix:hygiene` | 修复换行符格式报错 | 自动统一混用 CRLF/LF 并按既有风格补齐文件尾换行 |
| ─── | ─── | ─── |
| `npm run check:budgets -- --list` | 查看常驻文档占用 | 列出 `AGENTS.md` 与 `docs/ARCHITECTURE.md` 当前词字数与字节数 |
| ─── | ─── | ─── |
| `npm run check` | 交付前与 CI 最终验收 | 依次执行全部 8 项标准门禁（与 CI 完全同源） |

## 2. 质量门禁与测试分层

本地与 CI 统一通过调度器 [scripts/run-gates.mjs](../scripts/run-gates.mjs) 执行（支持 `--mode quick|doc-sync|check` 与 `--test <layers>`）。调度器动态发现每个测试层下的 `*.test.mjs`，并在任意测试层为空时直接报错，防止测试目录被误删后静默通过。

### 全量门禁清单（`npm run check`）

| 门禁 | 脚本 / 入口 | 性质 | 具体检查内容 | 失败时处理或豁免 |
| :--- | :--- | :--- | :--- | :--- |
| `doc-budgets` | [verify-doc-budgets.mjs](../scripts/verify-doc-budgets.mjs) | 阻塞 | 按 [doc-budgets.manifest.json](../scripts/doc-budgets.manifest.json) 校验常驻文档的中英混合词字数与 LF 字节上限 | 将细节下沉至按需文档或精简表述；确有必要再调整清单上限 |
| ─── | ─── | ─── | ─── | ─── |
| `md-links` | [verify-md-links.mjs](../scripts/verify-md-links.mjs) | 阻塞 | 校验全部受管/未忽略 Markdown 的本地相对链接存在且 URL 编码合法（自动跳过代码块与外部 URI） | 修正失效相对路径或补齐目标文件 |
| ─── | ─── | ─── | ─── | ─── |
| `boundaries` | [check-boundaries.mjs](../scripts/check-boundaries.mjs) | 阻塞 | 扫描 `src/`：禁止业务域互相导入或反向导入 `src/app/`、禁止 `src/foundation/` 反向依赖上层、禁止空 `catch {}`、单文件上限 500 行 | 调整依赖方向或拆分文件；确需超 500 行时添加 `// harness-allow(file-size-cap): <原因>` |
| ─── | ─── | ─── | ─── | ─── |
| `test-patterns` | [check-test-patterns.mjs](../scripts/check-test-patterns.mjs) | 阻塞 | 扫描 `tests/`：禁止 `.only`/`.skip`/`.todo`（含 `node:test` 选项形式）、禁止固定 `setTimeout` 睡眠、禁止空断言 `assert.ok(true)` | 改为确定性事件同步与可观测断言（仅 `tests/architecture/` 反例样本允许 `// harness-fixture`） |
| ─── | ─── | ─── | ─── | ─── |
| `hygiene` | [check-file-hygiene.mjs](../scripts/check-file-hygiene.mjs) | 阻塞 | 扫描受管/未忽略文本文件（尊重 `.gitignore`）：JSON 语法合法、无 Git 合并冲突标记、无混用 CRLF/LF、以换行符结尾 | 换行问题执行 `npm run fix:hygiene`；JSON 语法或冲突标记手动修复 |
| ─── | ─── | ─── | ─── | ─── |
| `provisional` | [check-provisional.mjs](../scripts/check-provisional.mjs) | 阻塞 | 扫描受管/未忽略文本文件的 `provisional` 暂行标记：`since + 默认 15 天` 到期未处理、缺 `since`/理由、非法日期或 `ttl` 均报红；`long-term` 带理由豁免 | 转正/移除暂行做法，或把 `since` 重确认为当日；长期暂行改用 `long-term` 并写明理由 |
| ─── | ─── | ─── | ─── | ─── |
| `tests` | `node --test` | 阻塞 | 运行全部三层测试（`unit` + `boundary` + `architecture`） | 修复源码实现或同步修正测试预期 |
| ─── | ─── | ─── | ─── | ─── |
| `contract-touch` | [check-contract-touch.mjs](../scripts/check-contract-touch.mjs) | 非阻塞提醒 | 检测 `src/domains/<name>/` 源码改动但对应 `contract.md` 未同步变动时输出 `WARN`（GitHub Actions 中转为 `::warning` 注解） | 行为或契约变化时同轮更新 `contract.md`；纯内部重构在交付说明写明依据即可 |

### 三层测试职责

- **单元测试（`tests/unit/`）**：覆盖 `src/foundation/` 与独立业务服务的纯逻辑、参数校验与数据结构边界，零外部依赖、毫秒级完成。
- **真实装配边界测试（`tests/boundary/`）**：直接通过对外入口 `createApp()` 验证用户与协议可见行为（如 4 MiB 无损冷回放、增量截断标记、跨租户隔离与配额回收），拦截底层单测无法捕获的上层截断或绕过。
- **架构与护栏自测（`tests/architecture/`）**：校验关键文档入口与源码锚点真实存在，并对全部静态门禁和安全 Hook 做正反例测试，确保规则既真的会拦、也不误杀正常操作。

### 暂行决策防残留（provisional）

[check-provisional.mjs](../scripts/check-provisional.mjs) 把"临时破例须防残留"落成确定性门禁：就近写一行 `provisional` 标记，按 `since + 默认 15 天` 计算到期，超期未处理即报红（`npm run check:provisional` 可单独跑）。

标记格式（代码注释或文档散文均可；**文档里的格式示例须放代码围栏或行内代码内**，扫描时会被剔除）：

```js
// provisional(since=2026-12-01): 等上游库修复 X，暂用轮询
// provisional(since=2026-12-01, ttl=30): 自定义 30 天窗口
// provisional(long-term): ETA 未知的长期暂行，必须带理由
```

- **必填**：`since=YYYY-MM-DD`（决策当日）与冒号后的理由，缺任一即红；`ttl=N` 可选，覆盖默认 15 天。
- **到期处理**：转正为不变量、移除暂行做法，或把 `since` 重确认为当日——这个改动动作本身就是定期复查。
- **长期豁免**：`long-term` 跳过到期检查，但必须带理由，避免无期限残留。
- **已知局限**：到期按墙钟日期判定，时间流逝会让无关提交也触发红灯（这是防残留的本意）；标记可被改写措辞重置 `since`，且大小写敏感（约定小写），散文中形如 `provisional(…)` 的非标记文本可能误报（示例请用行内代码/围栏包裹）——属提醒级门禁而非安全边界。

## 3. Agent 安全 Hook 说明

- **定位与机制**：由 [.agents/hooks.json](../.agents/hooks.json) 注册的 `PreToolUse` **确定性防手滑绊线（tripwire）**，在 Agent 执行命令或写入/编辑文件前调用 [scripts/hooks/guard-tool.mjs](../scripts/hooks/guard-tool.mjs)（超时 10 秒）。它用于拦截高频危险误操作，不能替代操作系统或容器级安全沙箱。
- **默认失败关闭（Fail-Closed）**：若 stdin 为空、JSON 解析失败或载荷结构无法识别，脚本一律返回 `{"decision":"deny", ...}` 拒绝放行。

| 防护类别 | 拦截范围 | 正常放行示例 |
| :--- | :--- | :--- |
| 绕过门禁 | `--no-verify`、`git commit -n`（含组合短选项及 `&&`/`;`/`\|` 多段复合命令） | 常规 `git commit`、`npm run check` |
| ─── | ─── | ─── |
| 强推保护分支 | `git push --force`/`-f` 推送至 `main`/`master`、省略目标分支强推、`+refspec` 强推保护分支（兼容 `git -C` 等全局参数） | `git push --force-with-lease`，或显式推送非保护功能分支 |
| ─── | ─── | ─── |
| 高危递归删除 | POSIX `rm -rf`/`-r -f` 及 Windows `Remove-Item`/`ri`/`rmdir`/`rd` 递归删除根目录、`.`、`..` 或家目录 | 删除普通构建产物目录（如 `rm -rf dist`） |
| ─── | ─── | ─── |
| 受保护路径与密钥 | 通过文件工具或 shell 重定向（`>`、`>>`、`Out-File`、`Set-Content`、`Add-Content`、`tee`）修改 `.env`/`.env.*`、`dist/`、`node_modules/`、`.git/` | `.env.example`、`config/.env-schema.json`、正常源码文件 |

- **运行时适配与人工冒烟**：不同 Agent 运行时的 Hook 配置文件路径、工具名 `matcher` 与启动工作目录可能存在差异（本仓配置默认按 `.agents/` 为工作目录调用 `../scripts/hooks/guard-tool.mjs`）。自动化测试仅覆盖脚本函数与子进程协议；接入真实 Agent 环境后，需人工先触发一次预期被拦截的受保护路径或高危命令（确认确实被拦），再验证正常命令不被误杀。

## 4. CI 流水线说明

配置文件：[.github/workflows/ci.yml](../.github/workflows/ci.yml)。

- **触发时机**：推送到 `main` 分支（`push`）或任意 `pull_request`。
- **运行矩阵与权限**：仅授予最小只读权限 `contents: read`；矩阵覆盖 `ubuntu-latest` / `windows-latest` × `Node 20` / `Node 22`（`fail-fast: false`，一次性暴露全部跨平台问题）；拉取完整 Git 历史（`fetch-depth: 0`）以便做契约触碰 diff 对比。
- **本地与 CI 同源**：流水线直接执行 `npm run check`，不维护独立于本地的额外校验逻辑；同时注入 `CONTRACT_BASE_REF`（PR 基线分支）与 `CONTRACT_BEFORE_SHA`（push 前置提交），让 `check-contract-touch` 在 GitHub Actions / PR 中输出 `::warning` 注解提醒。
- **自动化覆盖边界**：CI 覆盖全部 8 项门禁及双操作系统 × 双 Node 版本验证；真实 Agent 运行时对 `.agents/hooks.json` 的发现与实时拦截未在 CI 中挂载，需人工真机冒烟确认。

## 5. 按需 Skill 与共享/私有边界

- **提交前核对 Skill**：[.agents/skills/pre-pr-check/SKILL.md](../.agents/skills/pre-pr-check/SKILL.md) 在准备提交 PR 或完成高风险改动（涉及核心架构、业务契约、工程护栏/CI 或其他高风险逻辑）时按需加载，提供门禁复跑、Bug 防复发沉淀与独立只读 Review 维度（完整触发范围以该 Skill 为准）。
- **团队共享（入库）**：`README.md`、`AGENTS.md`、`docs/`、`src/domains/*/contract.md`、无密钥 `.agents/`（Hook 与项目 Skill）、`scripts/`、`tests/`、`.github/workflows/ci.yml`。
- **本机私有与临时产物（见 [.gitignore](../.gitignore)，严禁入库）**：`AGENTS.override.md`、`*.local.md`、`*.local.json`、`HANDOFF.md`、`.scratch/`、真实 `.env` / `.env.*`（`.env.example` 除外）以及构建与日志目录（`node_modules/`、`dist/`、`coverage/`、`*.log`）。跨项目个人偏好留在各自开发机的用户全局配置中。
