# D01 · LibreChat 本地底座验证

执行者：Codex。开始 / 完成：2026-10-24。状态：已完成（本地 mock smoke 范围）。

## 固定版本与组织方式

- 上游：<https://github.com/danny-avila/LibreChat>（当前网页重定向至 LibreChat-AI/LibreChat）。
- Tag：`v0.8.8`；commit：`e8f3be08623663d4ad7f7241e693c94469b63bb0`。
- [上游 release](https://github.com/LibreChat-AI/LibreChat/releases/tag/v0.8.8) 标记为 **Pre-release**；本次选择此已发布 tag 做候选验证，不将其称为 stable release。
- 源码：`work/LibreChat/`，独立 shallow clone、detached HEAD；上游文件未修改，`.env` 为被忽略的本地文件。父目录目前无 Git；父级 `.gitignore` 已排除 `work/`。未来正式 fork/import 时单独确定仓库组织，保留上游历史；本次不建立 `app/` 或发布远端 fork。
- 官方镜像：`registry.librechat.ai/librechat-ai/librechat:v0.8.8`。
- 镜像 index digest：`sha256:5b706bcee1ca154a1e2987303aaeca0eb27f97919cccee4bb604226c2f8abf61`。
- ARM64 manifest：`sha256:0dba606ca84b6fdf313718d11e4fbf6874baf0122269676d83db3987377151e2`。
- 镜像 `BUILD_COMMIT` 与固定源码一致，运行中 package 为 v0.8.8 / Node v24.16.0；见 [runtime.json](evidence/d01/runtime.json)。MongoDB 同样固定实际下载的 index digest。

## 环境与运行范围

macOS 26.6.2 / Apple Silicon arm64；Docker 29.7.2；Docker Compose v5.5.1。主机 Node v24.14.1 / npm 11.11.0 仅执行验证脚本；上游 `.nvmrc` 与 Dockerfile 指定 Node 24.16.0，packageManager 指定 npm 11.13.0。应用使用官方预构建镜像，不以主机 Node 编译源码。

按[官方 Docker 方法](https://www.librechat.ai/docs/local/docker)和源码中的 override 示例，复用上游 `docker-compose.yml`，叠加项目 override：固定应用镜像、绑定 `127.0.0.1:3080`、独立 container/project/volume 名称，运行 API、MongoDB 8.0.20 和本地 mock provider。SEARCH 关闭；Meilisearch、RAG、pgvector、admin panel 不启动，也未验收。MongoDB 无宿主端口，数据保存在本验证 project 的 named volumes。

模型 endpoint 名为 `Foundation Mock`，只返回固定文字，用于验证请求、stream、持久化链路；没有真实 inference。mock 不调用任何外部 API。浏览器 smoke test 阻止非本机网络请求。未连接瑞幸。

密钥由 `prepare.mjs` 生成并写入 `work/LibreChat/.env`（权限 600），不打印值。测试账号使用 `example.test` 邮箱及运行时随机密码，密码只在测试进程内存中；截图、结果不包含密码或 session。不要执行并分享完整 `docker compose config` / `docker inspect` / `.env` 输出。

## 复现

以下命令从项目根目录执行：

```bash
# 首次获取源码（目录已存在时无需再次 clone）
git clone --depth 1 --branch v0.8.8 https://github.com/danny-avila/LibreChat.git work/LibreChat
git -C work/LibreChat rev-parse HEAD
node scripts/foundation/prepare.mjs
bash scripts/foundation/run.sh config --quiet
bash scripts/foundation/run.sh up -d api
curl --fail http://localhost:3080/health
node scripts/foundation/inventory.mjs
node scripts/foundation/smoke.mjs
```

`smoke.mjs` 需要 Playwright 和本机 Google Chrome。默认使用当前 Codex bundled Node packages 路径；其他环境用 `FOUNDATION_NODE_MODULES` 指定已安装 Playwright 的 node_modules 绝对路径。该脚本注册一个新测试账号，并会重启本验证 project 的 API 和 MongoDB，检查持久化。

访问：<http://localhost:3080>。自行注册本地账号后可体验固定 mock 回复。停止环境：

```bash
bash scripts/foundation/run.sh stop
```

再次运行 `up -d api` 保留原数据。不要为日常停止附加删除 volumes 的参数。

## License 与依赖核查

源码根 `LICENSE` 与 `packages/data-schemas/LICENSE` 为 MIT，保留原版权和许可声明。根及多个 workspace 的 `package.json` license metadata 为 ISC，与根 LICENSE 存在差异，后续分发需保留各自声明并核对。

`package-lock.json` 静态扫描共 3152 个 dependency entries（含 dev、optional 和多个平台包，非唯一运行时包数）；951 个条目缺少 license metadata。完整统计和需要复核的条目见 [source-inventory.json](evidence/d01/source-inventory.json)。其中：

- `@img/sharp-libvips-*`、`heic-to` 含 LGPL metadata。
- 多个 DiceBear avatar 包含 CC-BY-4.0 或 `See LICENSE file` metadata。
- `dompurify`、`jszip` 等声明多许可选项；需根据实际分发内容选择并保留适用声明。
- MongoDB 镜像、Node 镜像及其 OS/系统包有各自许可，根项目 MIT 不覆盖它们。
- logo、品牌与字体/图形素材的完整权利核查尚未完成；对外发布前需完成实际分发清单和 third-party notices。

本次完成源码与 lockfile 层面的许可初查，支持继续本地评估；未作全量第三方许可批准。

## 验收证据与边界

执行结果见 [Validation Log](validation-log.md)；机器结果见 [smoke-results.json](evidence/d01/smoke-results.json)。D02 的 memory、MCP 用户凭证、双用户隔离与 approval 核实仍待执行；ADR 保持 Proposed。

启动日志提示 RAG 未运行（本次明确关闭）；调度器因未配置 shared stream store 或 single-process assertion 而拒绝 schedule writes。基础聊天正常，此项留待 D02 核实后台能力。源码本地编译、真实模型 inference 和全新机器复现未执行。
