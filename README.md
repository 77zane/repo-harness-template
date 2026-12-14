> **给 AI 的参考说明（参考本仓为目标项目建 Harness 时先读，勿照抄进目标项目）**
>
> 本仓是**仓库级 AI 工程 Harness 参考示例**；下方示例业务及 `src/`、`docs/`、`tests/` 仅为演示，落地时全部替换为目标项目真实业务与检查体系。
>
> **目标**：为目标项目建成一套**克制、可执行、人机共读、贴合现状**的工程护栏——只装靠口头守不住的结构性限制，让后续人机低成本看懂怎么跑、红线在哪、门禁护了什么。
>
> **落地原则（目录与工具选型按目标项目自行决策）：**
> 1. **原型零 Harness，聊透后再建、按痛点演进**：原型未定型前不装护栏；聊透项目形态搭出原型后，起步只装核心确定性约束（文档预算、断链、架构边界、暂行标记超期、真实外部边界测试），不预装通用防呆与冗余 Hook，后续按真实痛点生长。
> 2. **按规模、技术栈与耗时适配**：小项目做减法；优先接入目标语言成熟原生工具链；涉及 UI/数据库/外部协议时补真环境冒烟或 E2E；按测试耗时划分“迭代快检（自动）”与“全量门禁/全量回归（提交前人工确认）”；测试依赖构建产物（如浏览器 E2E 测 `dist/`）时，产物比源码旧须在门禁汇总里提示，避免测的是旧版本；多仓各保持独立可跑。
> 3. **核心检查 Agent 无关**：规则入口与按需 Skill/Hook 按团队 Agent 运行时适配，但核心验证命令本地与 CI 同源、不绑特定 Agent。
> 4. **共享与私有分离**：团队与 CI 共同依赖的文档、门禁和无密钥配置入库；本机路径、密钥与临时产物走 `.gitignore`；个人习惯留本机全局配置。
> 5. **活文档职责切净、先文档后开发**：不写历史流水账（线上变更与部署历史单独放一份只追加的部署记录，活文档只写当前版本和回滚点），按门面 / AI 协议 / 业务架构 / 工程手册归口、不跨文档重复；架构与契约变更先更新活文档再编码。交付目标项目的初始 Harness 前须实跑统一验证命令确认通过，并按 [harness-review](.agents/skills/harness-review/SKILL.md) 做一次三角度验收。

---

# 会话回放与配额服务

零外部依赖的 Node.js（>= 20）无头会话服务示例，提供单会话历史字节无损回放、按序号增量续传与租户级活跃会话配额隔离。

## 核心能力

- **4 MiB 全量无损冷回放**：客户端冷挂载（`sinceSeq == null`）原样返回环形缓冲区中保留的全部历史字节，拒绝任何静默截断。
- **单调序号增量续传**：客户端携带 `sinceSeq` 重连时仅返回增量字节，若期间发生环形淘汰则显式标记 `truncated: true`。
- **租户级并发配额控制**：按租户限制活跃会话上限，支持幂等注册、超限原子拒绝与关闭时干净回收。
- **参数快速失败（Fail-Loud）**：构造期与入口处严格校验数值与字符串入参，非法配置立即抛出结构化错误。

## 快速开始

环境要求：**Node.js >= 20**（零第三方依赖，克隆后无需执行 `npm install`）。

本示例为无头模块服务，装配入口为 [`createApp()`](src/app/server.mjs)，可直接通过 Node ESM 调用：

```js
import { createApp } from './src/app/server.mjs';

const app = createApp(); // 默认：单会话保留 4 MiB 历史、单租户上限 8 个活跃会话
app.openSession('tenant-a', 'sess-1');
app.appendOutput('tenant-a', 'sess-1', 'hello replay\n');

const snap = app.handleAttach('tenant-a', 'sess-1'); // 冷挂载全量无损回放
console.log(Buffer.from(snap.data).toString('utf8'), snap.latestSeq, snap.truncated);

app.closeSession('tenant-a', 'sess-1'); // 同步释放租户配额与回放缓冲
```

运行全量本地验证（与 CI 同源执行全部 5 项门禁，含三层测试）：

```bash
npm run check
```

## 文档导航

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) — **工程护栏与开发手册（人机共读）**：完整命令表、5 项门禁与 `provisional` 规则、三层测试、CI 流水线、按痛点演进护栏流程及共享/私有隔离。
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — **架构与业务红线**：全局承重墙、模块分层、源码锚点与业务域契约入口（各业务域细则见 `src/domains/<name>/contract.md`）。
- [docs/pending-alignment.md](docs/pending-alignment.md) — **待对齐**：已定、代码未跟上的方向，全仓唯一允许文档与代码不一致处。
- [AGENTS.md](AGENTS.md) — **AI 协作协议**：面向 AI 编程 Agent 的常驻硬红线与按需路由。
