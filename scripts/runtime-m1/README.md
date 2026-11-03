2026-10-29：L01已应用既有云端并通过最小smoke，两台VM均恢复节省停机；下方2026-10-28 source update为历史状态。详见L01 delivery。

# M1 · 最小云端链路候选

2026-10-28 source update：当前代码已加入 [L01 task contract](../../docs/delivery/task-foundation-l01.md)，本地 acceptance 通过，**尚未更新云端 deployment**。新版需一起部署 task-store / worker-contract modules 和 Compose mounts，并生成 Idempotency-Key header。支持 `取消任务 <id>`；running 中断进入 needs_review。hard crash 的 writer lock 需先确认 broker 离线再人工处理。下面描述已部署的旧 M1 行为，原 JSON demo 的限制属于历史验收边界。

状态：**本轮最小云端链路已通过验收，demo在线**。结果及限制见 [M1交付](../../docs/delivery/runtime-m1.md)。沿用 M0 的 LangGraph 候选，不代表完成 Runtime 选型。

## 已部署的体验

复用 C01 登录、历史、Qwen 聊天；开启模型选择，新增 `M1 Runtime / m1-agent`。选择后发：

> 读取工作区的合成订单数据，用工具计算总额，然后生成中文 Markdown 报告，说明数据来源和计算过程。

应返回 `M1_TASK=<id>`。接受后可关网页。重新登录、打开原聊天发送 `查看任务 <id>`；也可新聊天发送 `我的任务` 找回 ID。结果含步骤、最终回复和报告原文，使用现有代码块下载按钮保存 `code.md`。下载在客户端从已经鉴权取回的报告文本生成，无公开文件 URL。云端实际下载已验证；下载文件比服务器报告多一个末尾LF，其余字节一致，详见验收证据。

这是显式查询结果的最小交互，没有自动进度推送。查询不会重发原始任务或调用模型。仅绑定配置的一个内部 user ID，其他登录用户不能使用该 runtime；原 Qwen 服务保留。

## 部署步骤（本轮已获明确授权并执行）

前提：用户明确批准在现有共享 ECS 新增两个容器、短暂重建 API。保持现有 Mongo 数据卷、账号、凭证、安全组、Caddy 和配置原文件。先只读确认可用内存大于1GiB、磁盘大于2GiB，固定镜像存在；否则停下，不升级或购买。

将本目录无凭证包上传并解压至 `/root/personal-agent-chat/scripts/runtime-m1`。在服务器通过既有可信账号信息确认发起者的内部 ID，不打印邮箱、密码、cookie、token、Key或全量用户记录。只对已明确的目标用户取 ID，禁止自动选择首个用户。

在 `/root/personal-agent-chat`：

```sh
node scripts/runtime-m1/prepare.mjs <已确认的内部user_id>
bash scripts/runtime-m1/run.sh config --quiet
bash scripts/runtime-m1/run.sh up -d --no-deps m1-broker m1-runtime api
```

`prepare` 保存独立随机 bridge / worker token，只生成 ignored private 文件；不修改现有 `.env` 或原 cloud YAML。不得输出完整 Compose config / inspect / env / 原始日志。API 只改挂载的 YAML 和增加内部 bridge token；会短暂重建，可能中断正在进行的聊天。

仅使用既有固定镜像，不新增依赖、无新增端口。Runtime非root、只读rootfs、无模型Key，只有 internal执行网络；可信broker单独读取仅模型字段的私有配置文件，持有Key并限制推理。新增总内存上限704MiB、CPU上限0.75核；本轮云端限定检查通过，完整安全面仍未验证。

模型总调用最多12次，每任务最多6次，每次最多1024输出tokens；最多接受3个任务，查询不占预算，失败不自动重试。worker接受后延迟10秒，便于在执行完成前关闭网页。全部任务仅固定合成数据、三项工具，报告分task目录保存。不得用删除状态库重置预算反复测试。

## 必要验收与停止

只执行一次真实网页提交 → 已接受 → 关网页 → 后台完成 → 原任务查询 → 下载并比对内容；检查匿名 / 错用户查询，以及执行容器无模型Key和公网绕过。用已有受控QA身份做负向检查，未获授权不新建用户、不读取朋友账号凭证。任何失败先保留证据，最多一次定点修复复测，不展开聊天回归和压测。

现有共享ECS上的两个普通容器只能证明云端链路，每用户独立VM验收保持未验证。JSON状态库仍是单进程实验存储；运行中崩溃恢复、事务、幂等提交、完整取消、多租户和生产安全不在本轮通过范围。

## 回退（仅在已部署后）

```sh
bash app/chat/run.sh cloud up -d --no-deps api
bash scripts/runtime-m1/run.sh stop m1-runtime m1-broker
```

原 C01 renderer / `.env` / cloud YAML不变，回退将API重新挂载原配置；保留Mongo、聊天、M1状态与报告。**禁止** `down -v`、删除原目录或覆盖凭证。不自动停止整台ECS，以免影响现有聊天。

## 本次已执行检查与证据

```sh
node --check scripts/runtime-m1/broker.mjs
node --check scripts/runtime-m1/worker.mjs
node --check scripts/runtime-m1/prepare.mjs
bash -n scripts/runtime-m1/run.sh
node scripts/runtime-m1/check.mjs
node scripts/runtime-m1/config-check.mjs
```

当前入口：[ChatUI](https://chat.47.76.111.236.sslip.io/)。选择 `M1Runtime → m1-agent`；仅本人可用，交付时剩余2个任务名额 / 8次模型调用。`cloud-check.mjs`在云端操作员环境执行；`public-check.mjs`使用原有合成QA账号，仅本地operator执行，不上传QA凭证。

`check.mjs`仅临时本机 HTTP 与合成数据，无Docker/runtime/真实模型；需要本机监听权限。`config-check.mjs`使用临时合成配置检查Compose merge，不启动容器、不访问已有秘密。均不替代云端实际验收。
