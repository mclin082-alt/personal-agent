# S0 · 项目脚手架

任务：N04 的第一步（[Stage 1 架构 §12](../design/stage1-architecture.md#12-构建顺序walking-skeleton)）。依据：[ADR 0012](../decisions/0012-stage1-code-architecture.md)。
状态：**本地验收通过**（2026-11-03）；容器实际运行与 GitHub Actions 首次运行未验证。见文末「结果」。

## 目标

搭好可运行、可测试的空项目骨架，让 S1 起每一步都只需要往模块里加代码。S0 不包含任何产品功能。

## 范围

包含：workspace、TypeScript、lint、测试、数据库 migration、任务队列、`api` / `worker` 两个进程入口、PWA 空壳、`domain` 任务状态机、日志脱敏、模块边界检查、Docker Compose、CI 配置。

不包含：注册登录（S1）、模型调用（S2）、任何用户数据、云端部署（S7）。

## 验收标准

| ID | 标准 | 验证方式 |
| --- | --- | --- |
| S0-1 | pnpm workspace 包含 `app/web`、`app/server`、`packages/domain`；`app/chat` 不在 workspace 内；所有依赖固定精确版本，lockfile 入库 | `pnpm install --frozen-lockfile` 成功 |
| S0-2 | 一条命令完成全部检查：格式与 lint、TypeScript strict 类型检查、单元与集成测试、模块边界检查 | `pnpm check` 通过 |
| S0-3 | 数据库 migration 可从空库执行，重复执行无副作用 | `pnpm db:migrate` 连续执行两次 |
| S0-4 | `api` 进程：`GET /api/healthz` 在数据库可用时返回 200，并报告 worker 心跳状态；数据库不可用时返回 503 | 集成测试 + 手动 curl |
| S0-5 | `worker` 进程：启动任务队列，执行心跳 job 并写入数据库；`api` 能读到最近心跳 | 集成测试 + 手动运行两个进程 |
| S0-6 | `app/web`：PWA 可构建（生成 manifest 与 service worker），首页显示系统状态，响应结构用 `domain` 中的共享 schema 校验 | `pnpm --filter @pa/web build` |
| S0-7 | `domain` 任务状态机与 [设计 §4](../design/stage1-architecture.md#4-生命周期与状态) 一致：每个合法转移、非法转移被拒、`model` 不是合法执行者、终止状态不再提醒 | 单元测试 |
| S0-8 | 日志脱敏：消息正文、密码、凭证、token、cookie 等字段不出现在日志输出 | 单元测试 |
| S0-9 | 模块边界：模块只能导入其他模块的 `index.ts`；`platform` 不能导入模块；`domain` 不做 IO | 边界检查脚本 + 其单元测试 |
| S0-10 | 配置在启动时用 schema 校验，缺少必需环境变量时进程拒绝启动并给出明确错误 | 单元测试 |
| S0-11 | `deploy/compose.yaml` 描述 postgres、api、worker | `docker compose config` 校验；容器实际运行视环境而定 |
| S0-12 | GitHub Actions 在 push 时运行安装、migration、`pnpm check` 与 web 构建 | workflow 文件入库；首次运行结果另记 |

## 本地运行

前提：Node 22、pnpm 10、PostgreSQL 16（本地或容器均可）。

```bash
cp .env.example .env
```

```bash
pnpm install --frozen-lockfile
```

```bash
pnpm db:migrate
```

```bash
pnpm check
```

分别在三个终端运行 `pnpm dev:worker`、`pnpm dev:api`、`pnpm dev:web`，打开 <http://localhost:5173>。

## 结果

执行环境：云端开发容器，Node 22.23.4、pnpm 10.28.0、本地 PostgreSQL 16。依赖版本按「发布满两周、非预发布」选取并精确固定（TypeScript 7.0.2、Fastify 5.12.7、drizzle-orm 0.45.4、pg-boss 12.38.0、zod 4.6.7、React 19.1.10、Vite 8.3.4、vite-plugin-pwa 2.0.0、Vitest 4.1.12、Biome 2.5.15）。

| ID | 结果 | 证据 |
| --- | --- | --- |
| S0-1 | 通过 | `pnpm install --frozen-lockfile` 成功；`app/chat` 不在 workspace；`.npmrc` 设 `save-exact` |
| S0-2 | 通过 | `pnpm check`：Biome 42 个文件无问题；三个包 `tsc` strict 通过；边界检查 20 个文件通过；测试 33 个全部通过（domain 18、server 15）。另验证：人为加入类型错误时 `tsc` 报错；人为跨模块导入内部文件时边界检查报错 |
| S0-3 | 通过 | 空库执行 `pnpm db:migrate` 两次均成功，只生成 `system_heartbeats` 表 |
| S0-4 | 通过 | 集成测试覆盖 200 / 503；实际进程 curl：worker 启动前 `{"status":"degraded","db":"ok","worker":{"status":"missing"}}`，启动后 `{"status":"ok",...,"worker":{"status":"ok"}}` |
| S0-5 | 通过 | 集成测试：经 pg-boss 队列执行心跳 job 并写库；实际运行 `main-worker.ts` 后 api 读到心跳 |
| S0-6 | 通过 | `pnpm --filter @pa/web build` 生成 `manifest.webmanifest`、`sw.js`；iPhone 13 视口截图显示三项「正常」：[s0-web-health.png](s0-web-health.png) |
| S0-7 | 通过 | 12 条合法转移逐条测试；其余所有 状态 × 事件 × 执行者 组合被拒；`model` 等未知执行者全部被拒；终止状态无出口、不提醒 |
| S0-8 | 通过 | 单元测试：正文、取件码、密码、token、手机号、邮箱、凭证、cookie、Authorization 均未出现在日志输出 |
| S0-9 | 通过 | 边界检查脚本 + 5 个单元测试 |
| S0-10 | 通过 | 单元测试：缺 `DATABASE_URL` 拒绝启动；错误信息不回显变量值 |
| S0-11 | 部分 | `docker compose config` 校验通过；本环境无 Docker daemon，**镜像构建与容器运行未验证**，S7 部署前验证 |
| S0-12 | 未验证 | workflow 文件已入库；本会话无法读取 GitHub Actions 结果（GitHub 工具连接失败），首次运行结果待查看 |

已知限制：

- 模块内部文件结构在 S0 只有 `system` 模块示范（`index` / `routes` / `jobs` / `repo` / `health`）；`system` 只访问无 `user_id` 的系统表，因此不接收 `UserScope`。
- `UserScope` 类型已定义，创建入口留给 S1 的 `identity` 模块。
- 未加入 PostgreSQL RLS（S1 决定）。
