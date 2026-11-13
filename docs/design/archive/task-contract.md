> Archived 2026-11-13 ([ADR 0037](../../decisions/0037-feishu-and-repo-split-by-question-and-one-front-door.md)): historical, kept as written; the current design / requirements are listed in [project-map §0](../../project-map.md).

# Task contract · L01

实现状态：代码已实现，本地 acceptance 与2026-10-29既有云端部署 / 最小smoke通过。依据 [ADR 0006](../../decisions/0006-l01-single-broker-task-contract.md)。验收入口：[L01 delivery](../../delivery/task-foundation-l01.md)。

## Identity / submission

只有持有 bridge credential 的可信 ChatUI server 可传 `X-M1-User`；后端从 session 填内部 user ID，broker 仅接受显式配置的 M1_OWNER。body / prompt 中的 owner 无效。worker credential 不能访问用户 API，bridge credential 不能访问 worker API。

`Idempotency-Key` 来自固定 LibreChat 的 `LIBRECHAT_BODY_MESSAGEID`（本轮实际观察为 assistant generation ID）。LibreChat 将同一 originating clientRequestId 附着到同一 generation；并发和 API restart 后重放已实测。broker 唯一性为 owner + key，同 key / 同 prompt 返回同 task，同 key / 不同 prompt 返回 409。新的独立聊天提交是新的操作。

POST `/v1/chat/completions` 支持新任务，以及显式命令 `我的任务`、`查看任务 <id>`、`取消任务 <id>`。查询与取消不需要新 key，不调用模型。GET `/tasks`、GET `/tasks/<id>`、POST `/tasks/<id>/cancel` 每次都校验 owner。

## Persistence / execution

单 broker 持有 state directory lock。写入顺序：临时文件 → fsync → atomic rename → directory fsync → 更新内存并回复。写入失败使进程退出，避免未知 commit 后继续接受任务。

POST `/worker/next` 原子发放一个 claim lease；每次只允许一个 active task。worker heartbeat 续租，所有 event / inference / completion 带 task ID + lease。action grant 持久化后才执行，action ID 完成后清除。迟到或伪造 lease 被拒绝。

| State | 允许的后续行为 |
| --- | --- |
| queued | claim → running；cancel → cancelled |
| running | 正常 complete / failed；cancel → cancel_requested |
| cancel_requested | 拒绝新 action / inference / complete；已获 grant 的 action 可以结束；worker unwind → cancelled |
| running / cancel_requested 遇 restart 或 lease expiry | needs_review；不自动 replay |
| complete / failed / cancelled / needs_review | 不再次 claim；查询保留原结果 / 错误 |

取消不撤销已经执行的外部动作。任何工具的“开始”以 broker grant 为边界；grant 已发出但响应仍在传输时也属于 in-flight。worker 丢失、broker 不可用或未知结果需人工核查。

## Operations / scope

正常 SIGTERM / SIGINT 在停止服务后释放 lock。hard crash 保留 lock；确认所有 broker 已停止后才能手工删除 `tasks.json.lock`。不得自动抢锁、删除 state 或重置预算。此版本只支持 single broker / single owner，既有 demo 的 3 task / 12 total inference / 6 per-task limits 保留。

合成三个 tools 是现有 runtime 的验证 workload。订单 approval、payment、official order reconciliation、multi-user routing、automatic lifecycle、capacity 不属于本次已验收能力。cloud deployment 的 filesystem、真实 TLS / ChatUI 配置应用与受控运行仍需部署时验证。
