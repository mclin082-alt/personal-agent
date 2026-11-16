# scripts/ 索引

每个子目录对应一个阶段的实验或交付。目录保持原位，因为 delivery 记录和已部署 VM 的操作说明引用这些路径。阶段划分见 [项目地图](../docs/project-map.md)。

| 目录 | 阶段 | 用途 | 状态（按最后记录） | 记录 |
| --- | --- | --- | --- | --- |
| `foundation/` | 1 · 瑞幸 + LibreChat | D01：固定 LibreChat 版本的本地 mock smoke | 历史；D01 已完成 | [D01](../docs/delivery/foundation-d01.md) |
| `connection/` | 1 · 瑞幸 + LibreChat | R01-E03：隔离云浏览器登录、凭证交接、MCP 只读；`cloud/` 为单用户远端部署包 | 历史；路线未关闭，L02 未开始 | [R01-E03](../docs/delivery/connection-r01-e03.md) |
| `../app/chat/` | 2 · C01 | 云端多用户 LibreChat 部署配置与验收脚本 | 已完成；所在 VM 已停机 | [C01](../docs/delivery/cloud-chat-c01.md) |
| `runtime-m0/` | 3 · 个人云平台 | M0：本地 LangGraph runtime 与 broker 实验 | 历史 | [M0](../docs/delivery/runtime-m0.md) |
| `runtime-m1/` | 3 · 个人云平台 | M1 云端最小链路；含 L01 task contract（`task-store.mjs`、`worker-contract.mjs`、`l01-check.mjs`） | L01 已完成；所在 VM 已停机 | [M1](../docs/delivery/runtime-m1.md)、[L01](../docs/delivery/task-foundation-l01.md) |
| `personal-vm/` | 3 · 个人云平台 | VM01：单用户独立 ECS、私网 TLS、路由 service | 已完成；该实例后改为运行 Hermes（HC01） | [VM01](../docs/delivery/personal-vm-vm01.md) |
| `lia-reuse/` | 4 · 复用开源产品 | LIA 原版验证、acceptance、E04 补丁 | 建议暂停，未采用 | [LIA](../docs/delivery/lia-reuse-spike.md) |
| `hermes-reuse/` | 5 · Hermes | H01-E01…E06 本地探针、模型代理、隔离与幂等检查 | 继续验证，未采用 | [Hermes 本地](../docs/delivery/hermes-reuse-spike.md) |
| `hermes-portal/` | 5 · Hermes | E07 受邀用户门户、tenant 路由、Google OAuth | 本地通过；云端多用户未部署 | [E07](../docs/delivery/hermes-reuse-spike.md#e07--local-trusted-portal-and-mobile-layout) |
| `hermes-cloud/` | 5 · Hermes | 本人云端 Hermes 的 HTTPS、systemd、iCloud 凭证辅助 | HC01 运行中；HC02–HC04 未完成 | [Hermes cloud](../docs/delivery/hermes-cloud.md) |
| `env-lifecycle-pe01/` | N12 · per-user environment | PE01-E01: minimal lifecycle manager (timer table, one container + volume per user, sleep / wake); needs Docker | E01 passed 2026-11-05; not production code | [PE01](../docs/experiments/PE01-per-user-environment.md) |
| `daily-log/` | Stage 1 · 工作记录 | `pnpm log:day`：从 git 生成某个工作日的提交表，写入 daily 文件 | 使用中（2026-11-05 起） | [daily 文件](../docs/delivery/daily/README.md) |
| `screen-check/` | Stage 1 · N17 | `n17-shoot.cjs`：给本地运行的应用注册用户、放入示例数据，并在四种宽度下截图（Playwright） | 使用中（2026-11-16 起） | [N17 finish guide](../docs/delivery/n17-finish-guide.md) |
| `pack-host/` | Stage 1 · 部署 | B12：`pnpm pack:host` 打主机代码包；`update.test.sh` 用假 Docker 测 `deploy/update.sh` | 使用中（2026-11-12 起） | [S7a 运行手册](../docs/delivery/stage1-s7a.md) |

新增目录时在本表登记阶段、用途与记录链接。
