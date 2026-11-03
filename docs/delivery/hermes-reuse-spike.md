# Hermes 本地验证

Latest status, recorded 2026-10-31: **E07 local identity/routing/chat passed; phone/friend acceptance remains open.** Two real A/B chats and 11 automated cases passed; local model budget is **48/50**. See [E07 results and next steps](#e07--local-trusted-portal-and-mobile-layout). Earlier sections below retain their historical state; later evidence supersedes their pending items. The separate owner-only cloud deployment is tracked in [Hermes cloud](hermes-cloud.md).

日期：2026-10-30；任务状态：待验证；路线：继续验证，未采用。

关联：[experiment ledger](../experiments/Hermes-reuse.md)。

固定 commit `92213f976785c3582502d84495cb4e5aad5833c8`；checkout `work/hermes-agent/`，独立状态 `work/hermes-state/`，PM 工具 `work/hermes-runtime/`。未修改上游源码。PM 安装、AIAgent 导入和 Dashboard 构建/loopback启动通过；可选 cua-driver 下载失败。

| 检查 | 实际结果 |
| --- | --- |
| Memory 存储 | 原版工具 add/patch/remove、跨进程恢复通过 |
| Cron 存储 | create/update/cancel、跨进程恢复通过 |
| 独立 home | B 未读到 A 的存储；未做恶意跨用户/OS isolation 验收 |
| 实际定时执行 | no-agent 合成脚本成功；须显式配置 PM interpreter，首次默认路径失败保留 |
| 真实模型 | 充值后 qwen3.8-flash 连通；真实文件、跨新进程 memory 保存/修改召回、自然语言 cron 创建通过；此前账户400保留 |
| Web | E03正式gateway下浏览器中文聊天通过；390px基本可用、布局待改进；真实手机未验收 |
| 未验证 | 运行中崩溃/长停机/unknown恢复、完整失败保护、真实手机与朋友首次连接、OS多租户隔离、云部署与容量 |

复现脚本在 `scripts/hermes-reuse/`；probe.py 从本机既有配置读取 credentials，仅内存使用，不打印或保存。`HERMES_TEST_MODEL` 指定型号；`HERMES_TEST_LIA_KEY=1` 从本机 LIA 配置读取 Qwen key。请求硬计数累计19，另有首次历史请求1，合计20；删除后 recall 被预算拦截并终止。不自动切换付费型号。

证据在 ignored `docs/delivery/evidence/hermes-reuse/`，原始 cron job/run ledger 在 ignored `work/hermes-state/cron/cron/`。没有调用真实品牌服务或发送外部消息。没有运行完整上游测试套件；功能检查直接调用原版工具/API，不等同自然语言验收。

当前判断：Hermes 值得继续验证；已通过的基本链路无需修改上游源码。下一轮优先正式 gateway/model 配置、真实到期本地投递、取消/删除新会话验收与手机入口。single-tenant 生产托管仍需每用户 whole-process OS isolation。

充值后结果与接入缺项见 experiment ledger；API harness 的 cron 工具需 CLI/gateway presence，首次遗漏导致模型搜索源码，补原版 CLI presence 后成功。测试提醒已取消、合成 memory 已删除。文件内容实际核对后保存在 ignored evidence。相对路径使用进程cwd，接入须明确配置 terminal 工作目录。


## E03 后续验证

正式gateway + API Server已启动验证；匿名chat401。自然语言memory删除后，新session明确没有偏好，实际USER.md为空。正式gateway自动到期执行真实模型fixture并保存H03-KEEP-OK，一次完成，独立进程再次tick无重复。

Web浏览器实际中文输入/回复通过；390×844布局截图在 evidence/hermes-reuse/e03/web-390.png，terminal字体偏小，metrics提示条占用空间。真实手机操作尚未验收。

自然语言“90秒后创建两条提醒”失败：不支持in 90s，模型改取绝对时间时触及5轮预算，明确报告未创建；调度通过的fixture为显式API创建，不能覆盖这条失败。自然语言取消/取消到期、gateway重启恢复、双用户安全隔离仍待验证。

本轮实际模型19次（含辅助title请求），上游源码未修改。检查git diff --check及Python编译；完整上游tests未执行。路线继续验证，未采用。下一轮优先用固定ISO时间复测自然语言创建/取消，再评估产品入口及每用户独立部署。


## E04 · 2026-10-30 · 本轮限定 gate 通过

用户授权最多30次，实际17次模型请求。qwen3.8-flash，原版源码未修改；配置工具轮次5→8，关闭标题模型升级。独立实验proxy执行硬限，结束已停止。

| Gate | 实际证据 |
| --- | --- |
| 自然语言固定时间创建 | 两条真实cron记录，ISO时间/时区/local/repeat正确；16.12秒 |
| 自然语言取消 | 指定任务删除，保留任务记录未改；12.12秒 |
| 取消后不执行 | 跨过到期时刻后，取消项execution=0、无output |
| 正常重启与missed one-shot | 停机跨过18:05:53，18:06:24重启，18:06:28成功；唯一执行和唯一输出 |
| 重复tick | 独立进程tick=0，无重复结果 |
| 同key重放 | 并发两请求+重放、gateway重启后重放，真实durable admission仅1条；不同body同key409 |
| 工具读取失败 | 文件不存在时模型明确报告失败，没有编造内容 |

原始证据在 ignored evidence/hermes-reuse/e04；check-e04.py与idempotency-e04.py可复核。首次幂等harness误断言每个HTTP响应ID应相同而失败，固定源码显示chatcmpl ID每次新建，后按真实admission唯一性核对；失败记录保留。响应ID不可作为业务去重依据。

已完成本轮定时管理和正常重启恢复验证。路线继续验证、未正式采用；下一步重点转向每用户独立环境/首次服务连接/手机体验。长停机超过catch-up窗口、运行中SIGKILL、未知外部操作结果等未验收，容量和生产可靠性未验收。


## E05 · 双环境隔离与合成连接

官方镜像固定digest 84b4ad58…，其revision与既有92213f9一致。两独立whole-process容器、各自数据/internal network，真实模型key仅可信代理持有。

36项API/文件/网络检查通过：匿名及异key拒绝、唯一session与messages跨环境404、非root/caps0/no-new-privileges、只挂本人数据、无Docker socket、跨tenant/公网/relay管理口阻断。A/B模型分别召回本人memory、通过本人的synthetic-school MCP返回对应作业。真实注册/user_id路由与朋友首连未验收。

第一次MCP fixture的旧FastMCP import与mcp2.x不兼容，A/B诊断耗尽轮次并明确未完成；修fixture后成功。会话默认ID按相同开场生成，在两tenant可同名但各自内容不同；负例改用显式唯一ID并复核。失败历史见ledger。

截至E05，用户授权50总上限，计数43，剩7。容器与临时代理为本地实验设施，不代表生产平台已交付。

## E06 · Google Calendar只读首连（过程及结果）

用户选择Google Calendar，且没有OAuth client。Chrome已创建独立测试项目，OAuth app信息已准备，停在Google User Data Policy条款步骤；未同意条款、未生成OAuth client、未读取日历。

测试adapter google-calendar-readonly.py已完成合成安全检查：PKCE/state/过期/重放、精确Calendar只读scopes、私有文件权限、HTTP认证及写方法拒绝。Token将留在可信侧独立vault，未挂给tenant。实际OAuth与API尚未验证。

需要本人在Chrome确认Google条款、完成Desktop client创建并安全下载JSON。后续只用本地路径交接；不要把secret/token/验证码粘贴到聊天。public Portal catalog本轮没有Google，不代表所有账号级connector都不可用；固定Google Workspace setup脚本存在广权限/手动交接，不用于本次只读授权。


E06 最新：本人已同意Google应用User Data Policy；随后明确即时确认启用Calendar API、创建Desktop client和仅加入本人测试账号三项。三项均完成，UI显示API Enabled / 1 test user，client JSON以0600保存到可信侧私有vault，secret未进入报告/模型/tenant mount。Chrome当前为PKCE只读授权页，待本人完成测试应用提示及两项Calendar只读授权。loopback callback运行中；真实Google token/API尚未验收。总模型计数43/50。


### E06 最终状态：真实只读链路通过

本人授权已完成。精确两项只读scope、token0600、真实refresh通过；Calendar API返回2个日历，未来7天events查询200、0条，未收集事件名称/详情。Hermes原版gateway经测试侧MCP真实调用返回2个日历和只读状态，耗时9.32秒。B容器用本人key访问A的Calendar bridge返回401；写方法405。

真实Google token仅可信vault持有；tenant A仅有专用bridge凭证。此结果包含自建只读adapter，未证明Hermes自带一键Google连接。真实撤销授权后的访问未检查；合成断开拒绝检查已通过。修复并记录callback的Google iss兼容与relay重启接口选择问题，未修改Hermes源码。

累计46/50次模型调用，本轮限定验收完成。朋友独立首连、产品身份路由、手机入口和真实取餐仍待完成；Hermes保留候选状态。详细失败与证据边界见experiment ledger。


## E07 · Local trusted portal and mobile layout

Updated 2026-10-31; checks performed 2026-10-30. **Local identity/routing/chat gate passed; overall task remains pending validation.**

| Area | Observed result | Remaining boundary |
| --- | --- | --- |
| Identity and tenant routing | Single-use invite activation; stable user UUID; server sessions; A/B ownership and forged-authority checks passed | Actual-user clean environments and cloud multi-user routing not accepted |
| Real chat | Browser A/B each reached its own Hermes container; expected markers independently found only in the intended runtime | Synthetic test accounts, not friend acceptance |
| Persistence and admission | Reload/restart retained state; concurrent replay did not dispatch twice; unknown results blocked for review | External operation idempotency and automated recovery unverified |
| Mobile UI | 390×844 browser emulation; chat-first layout, visible send button; screenshot retained | Physical devices and attachments unverified; separate HC02 Android typing issue remains open |
| Google Web OAuth | Per-owner flow, callback binding, exact scopes, refresh/disconnect code and synthetic checks implemented | Real Web client/consent absent; new vault is not yet connected to per-tenant Hermes MCP |

Validation: **11 automated test cases passed**, plus two real browser/model chats. Local E04–E07 model counter is **48/50**, leaving 2 requests; no new budget authorized. Full upstream tests were not run. Detailed failures, scope and next steps: [E07 experiment results](../experiments/Hermes-reuse.md#e07-implementation-and-observed-results). Operator instructions: [portal README](../../scripts/hermes-portal/README.md).

QA portal was last observed at `http://127.0.0.1:9171` on 2026-10-30. It is a local test entry; current availability has not been rechecked. Evidence is in ignored `evidence/hermes-reuse/e07/`.

Next: choose/document the multi-user deployment route → clean actual-user environments + HTTPS → real Web OAuth + per-tenant MCP → physical-phone checks → friend independently completes first connection and a read-only task. The separately delivered [personal cloud dashboard](hermes-cloud.md) is owner-only and uses a different installed revision. Its [HC02 Android keyboard issue](../experiments/Hermes-cloud.md#hc02--android-soft-keyboard-input-recovery) remains in progress in the available record.
