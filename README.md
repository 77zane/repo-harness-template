> **给 AI 的参考说明（参考本仓为目标项目建 Harness 时先读，勿照抄进目标项目）**
>
> 本仓库是一个可运行的**仓库级 AI 工程 Harness 参考示例**，展示护栏体系的一种落地形态；下方示例业务（“会话回放与配额服务”）及 `src/`、`docs/`、`tests/` 仅为演示，落地时须全部替换为目标项目的真实业务与检查体系。
>
> **最终目标**：为目标项目建成一套**精简、可执行、人机共读、贴合项目现状与当前 Agent 运行时**的工程护栏——让后续的 AI 和人类开发者都能低成本看懂项目怎么跑、承重墙红线在哪、门禁/Hook/CI 保护了什么，并能通过统一验证命令拿到真实绿灯。
>
> **落地注意说明（具体目录、工具选型与执行路径由你按目标项目自行决策）：**
> 1. **按项目规模、技术栈与仓库拓扑双向适配**：先摸清目标项目的语言栈、构建测试命令、仓库形态（单仓 / Monorepo / 多仓）与高风险边界。小项目做减法，不强套多层目录；目标语言已有成熟静态分析、依赖图或格式化工具时直接接入，不照搬本仓的零依赖示范脚本；涉及真实 UI、数据库或外部协议时补真环境冒烟或 E2E。若为多仓或多子项目结构，注意让各交付仓保持独立可跑、不被总控配置反向污染，并确保规则与钩子在团队使用的 Agent 下不会被漏读或路径失效。
> 2. **按当前 Agent 运行时自行适配协议**：本仓演示的是 `AGENTS.md` + `.agents/` 格式；落地时由你结合目标团队使用的 Agent 运行时（规则发现方式、Hook 协议、工作目录与工具匹配机制等）自行调整配置与挂载方式，但核心检查命令应保持 Agent 无关、本地与 CI 同源。
> 3. **划清共享与私有边界**：团队与 CI 共同依赖的文档、门禁、Skill 与无密钥 Hook 入库共享；含本机路径、密钥或临时状态的内容走 `.gitignore` 隔离；纯个人习惯留在本机全局配置，不放进业务仓。
> 4. **只维护“现在时活文档”，形成可证伪闭环**：入口文档保持精简路由与核心红线（防百科全书化膨胀），不建只写不读的历史复盘流水账；变动契约或修完真实 Bug 时，把经验直接沉淀进现行活文档、关键处简短 `Why` 注释，以及真实外部边界上“撤掉修复真会报红”的回归测试或静态门禁；新增或改动的门禁与 Hook 同步验证其确实能拦住反例。
> 5. **防反噬、平滑接入与全景可读**：原型未定型前保持零 Harness；存量老项目或临时破例可做有理由、防残留的定向豁免，避免门禁长期带病红灯；同时把目标项目“怎么跑、门禁/Hook/CI 各自做什么、哪些需人工确认”统一梳理进人机共读文档（参考本仓 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)）。交付前必须在目标项目实跑统一验证命令确认通过。

---

# 会话回放与配额服务

零外部依赖的 Node.js（>= 20）无头会话服务示例，提供单会话历史字节无损回放、按序号增量续传与租户级活跃会话配额隔离，并内置完整的工程质量门禁与 AI 协作护栏。

## 核心能力

- **4 MiB 全量无损冷回放**：客户端冷挂载（`sinceSeq == null`）原样返回环形缓冲区中保留的全部历史字节，拒绝任何静默截断。
- **单调序号增量续传**：客户端携带 `sinceSeq` 重连时仅返回增量字节，若期间发生环形淘汰则显式标记 `truncated: true`。
- **租户级并发配额控制**：按租户限制活跃会话上限，支持幂等注册、超限原子拒绝与关闭时干净回收。
- **参数快速失败（Fail-Loud）**：构造期与入口处严格校验数值与字符串入参，非法配置立即抛出结构化错误。

## 快速开始与常用命令

环境要求：**Node.js >= 20**（无需执行 `npm install`，零第三方依赖）。示例服务调用方式、各门禁明细以及 Hook / CI 完整说明见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

```bash
npm run check          # 全量标准门禁（共 8 项：7 项静态/契约门禁 + 三层全套测试，与 CI 同源）
npm run check:quick    # 快速反馈环（静态边界 + 测试反模式 + 文件卫生 + 单元测试）
npm run check:docs     # 文档硬预算、本地相对断链与领域契约触碰提醒
npm run test:boundary  # REAL-composition 真实装配输出边界测试
npm run check:budgets -- --list  # 查看常驻文档当前词字数与字节占用
npm run fix:hygiene    # 自动修复缺失尾换行与混用换行符
```

## 项目结构

| 路径 | 说明 |
| :--- | :--- |
| [src/foundation/](src/foundation/) | 跨领域共享底座（定容字节环 `ByteRingBuffer`、结构化错误与正整数校验），禁止反向依赖业务域 |
| ─── | ─── |
| [src/domains/replay/](src/domains/replay/) | 回放业务域与 [contract.md](src/domains/replay/contract.md)，管理单会话历史字节留存与挂载快照 |
| ─── | ─── |
| [src/domains/quota/](src/domains/quota/) | 配额业务域与 [contract.md](src/domains/quota/contract.md)，管理租户活跃会话配额与释放回收 |
| ─── | ─── |
| [src/app/server.mjs](src/app/server.mjs) | 真实应用装配入口 `createApp()`，组合各隔离业务域并暴露对外公共边界 |
| ─── | ─── |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 全局架构、共享底座契约、不可违背的承重墙红线与源码锚点 |
| ─── | ─── |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | **人机共读的运行与工程护栏说明**：项目如何运行、7 项门禁明细、三层测试、Hook 拦截规则、CI 流水线与本地隔离 |
| ─── | ─── |
| [tests/](tests/) | 三层测试：`unit/` 底层单测、`boundary/` 真实装配输出边界测试、`architecture/` 文档锚点与门禁反例自测 |
| ─── | ─── |
| [scripts/](scripts/) | 统一门禁调度器（`run-gates.mjs`）及预算、断链、架构边界、测试反模式、文件卫生、契约触碰与安全 Hook 脚本 |
| ─── | ─── |
| [AGENTS.md](AGENTS.md) | 面向 AI 编程 Agent 的唯一常驻路由入口与全局操作红线 |
| ─── | ─── |
| [.agents/](.agents/) | 标准 `PreToolUse` 安全守卫配置（`hooks.json`）与按需加载的高风险提交核对 Skill（`skills/pre-pr-check/`） |
| ─── | ─── |
| [.github/workflows/ci.yml](.github/workflows/ci.yml) | CI 流水线，与本地执行完全同一套 `npm run check` |

## 文档与工程护栏导航

- **看怎么跑 & Hook / CI / 门禁分别做什么**：阅读 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)（人类开发者与 AI 共读）。
- **看系统架构与业务红线**：阅读 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)，触及具体业务域时同步查看对应 `contract.md`。
- **AI 协作入口**：见 [AGENTS.md](AGENTS.md)；本机私有覆盖与临时文件已由 [.gitignore](.gitignore) 隔离，不会提交进版本库。
