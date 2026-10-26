# M1 · 最小端到端验证

日期：2026-10-26。负责人：Codex。**本轮最小云端链路：已完成；M1 原阶段整体：待验证。**

用户已明确批准按本方案修改现有共享ECS、保留账号 / 历史 / 凭证 / Qwen，不采购资源。本人亲自登录原ChatUI后执行验收。Experiment：[M1-E01](../experiments/M1-runtime.md)。操作与回退：[说明](../../scripts/runtime-m1/README.md)。

## 打开与亲手验收

入口：[ChatUI](https://chat.47.76.111.236.sslip.io/)；[本次原任务及结果](https://chat.47.76.111.236.sslip.io/c/68ff5622-8431-5e29-a460-4db27da70fa7)。使用本人原账号，M1仅绑定本人可信登录身份；朋友原Qwen仍保留。

1. 新聊天选择 `M1Runtime → m1-agent`（回复标签为 `M1 Runtime`）。
2. 发送：`读取工作区的合成订单数据，用工具计算总额，然后生成中文 Markdown 报告，说明数据来源和计算过程。`
3. 收到 `M1_TASK=<id>` 后关闭网页。接受后worker有10秒演示等待，后台继续执行。
4. 重新打开原聊天，发送 `查看任务 <id>`；或新聊天选择同一模型后发送 `我的任务`，找回ID。查询不会重新执行任务。
5. 看到 `complete`、三步工具及总额50元，点击报告代码块右上角下载按钮，得到 `code.md`。

本次已验收任务：`8868ea52-6545-4408-b6d5-20c3e931535b`。原任务可反复查询；交付时已用1个任务 / 4次真实模型调用，尚有2个任务名额 / 8次推理额度。若新任务用满6次调用，则另一个任务可能因总额度不足失败；这是有上限的demo，不要反复提交。查询和已有结果下载不消耗推理额度。未实现自动推送进度，结果通过明确查询返回。

## 必要检查结果

| 必要项 | 实际结果 | 证据与边界 |
| --- | --- | --- |
| ChatUI → 云端独立Runtime → ChatUI | PASS | 本人真实UI收到稳定task ID；真实千问4次推理，依次read_dataset / calculate_total / write_report，结果50元；回到同一会话可查最终结果 |
| 关闭网页后台继续、重开找回同任务 | PASS | 接受后约1秒关闭该网页，模型调用前已离开；页面关闭期间云端完成；重开原conversation并按同一ID查询，无需重发原prompt。首次DNS问题修复后继续原任务，无重复提交 |
| 实际下载并比对 | PASS（内容一致，注明末尾LF差异） | 点击现有下载按钮，用户提供实际落地文件 `/Users/lll/Downloads/code.md`。下载329字节，原报告328字节，精确多一个末尾LF，其余字节一致；原文件与可信任务存档SHA256相同 |
| 可信身份 / 匿名 / 错用户拒绝 | PASS | 本人由精确登录username在服务器解析内部ID；公网匿名读取结果和M1提交均401；已有合成QA读本次会话404，真实QA ChatUI查同task显示403 `single-personal-runtime`。broker匿名401、错owner404、body伪造403、本人200 |
| Runtime基本执行隔离 | PASS（限定检查） | 云容器UID1000、只读rootfs、无真实模型Key env / 文件、仅internal执行网络，直连example.com失败，无新增公网端口。共享宿主内核不代表每用户独立VM |
| C01保留 | PASS（受影响路径） | 原.env / cloud YAML hash及权限未变；用户数部署前后均3；两条既有本人conversation仍在、UI历史可见；模型接口仍有Qwen/qwen-plus。Mongo和Caddy未重建；未重复全套聊天回归 |
| 每用户独立VM | 未验证 | 仅使用现有共享ECS中的独立容器，本轮云链路通过不能替代此gate |

证据：[云检查](evidence/m1/cloud-check.json)、[公网API检查](evidence/m1/public-check.json)、[真实UI与下载](evidence/m1/ui-check.json)、[接受](evidence/m1/ui-accepted.png)、[后台完成](evidence/m1/background-complete.png)、[最终结果](evidence/m1/ui-result.png)、[错用户403](evidence/m1/ui-wrong-user-denied.png)、[原报告](evidence/m1/report.md)、[下载文件](evidence/m1/report-downloaded.md)。云检查原始安全摘要还保存在ECS `/root/m1-cloud-check.json`；本地JSON按Workbench受限输出转录并附截图。

## 具体修改与保留

- 新增 `scripts/runtime-m1` 最小实验适配：独立broker、worker、部署和检查脚本。原M0脚本保留。
- 新增可信broker与独立Runtime两个容器，合计内存上限704MiB / CPU 0.75核；只沿用已有固定镜像，无购买资源、升级机器或新增公网端口。
- API挂载独立生成的YAML，开启模型选择、增加M1 endpoint；从LibreChat管理员配置的可信header传递登录身份。客户端和prompt不能指定owner来授权。
- 原模型配置保持root私有权限；只在M1 ignored私有目录生成仅含模型字段的文件，由可信broker只读挂载。真实Key未进入Runtime、客户端、prompt或证据。
- API短暂重建一次；Mongo / Caddy保持原服务和数据卷。账号、历史、凭证及Qwen保留。仅重启Runtime一次用于下述DNS定点修复。

本轮没有改LibreChat上游源码，没有新任务面板；利用兼容endpoint、现有聊天历史和代码块下载。LangGraph保持本轮沿用候选，未宣布完整Runtime最终选型。

## 失败与一次修复

首次部署worker仍请求M0服务名 `broker`，本次实际服务名为 `m1-broker`；结果任务queued、0模型调用。修正一个地址并仅重启Runtime后，原task被领取并完成，未重发prompt、未删除状态重置预算。仅使用一次云修复，没有扩展实验范围。部署前补齐root私有模型文件到非root可信broker的最小权限适配，原文件权限未放宽。

自动验收工具的locator等待参数最初不符合工具契约，改为读取实际页面后及时关闭，任务未重复提交。下载按钮执行成功，但工具download事件超时，读取Chrome内部下载页被安全策略拦截；停止该路径，用户提供实际文件路径后完成本地比对。未绕过浏览器安全策略。

构造的QA API聊天请求只得到HTTP200内流式错误，未暴露报告，单凭该诊断证据不足；保留原结果，另以既有QA真实UI得到明确403补足验收。负向检查不调用真实模型。完整尝试历史见[M1 ledger](../experiments/M1-runtime.md)。

## 实际可核实费用

- **无新购资源。** 现有ECS继续运行，控制台显示实例与系统盘按每小时0.306元消耗试用额度。
- 当时控制台显示已用额度 **8.930 → 8.960元，差值0.030元**；非内地公网流量显示 **0.054 → 0.054GiB**（显示精度内未变）。[费用截图](evidence/m1/costs-observed.png)、[数值与边界](evidence/m1/costs-observed.json)。
- 此差值包含结算时滞、既有服务和两个观察点之间的实例运行消耗，**不是M1独占成本或实际现金扣款证明**。未核实正常价、最终账单或本任务归因金额。
- 本次Runtime真实模型调用 **4次**；当前实验broker没有记录provider token usage，尚未取得这4次请求的最终模型账单。先前约0.43元是按一小时和token假设的预算估算，不能写作实付金额。
- 为保留可亲手操作的demo，ECS及M1容器继续运行；仍消耗原实例试用额度。没有设置定时停机，也未擅自停掉原Qwen服务。

## 回退与仍未验证

当前demo健康可用，未触发整体回退。若需要回退：在 `/root/personal-agent-chat` 执行 `bash app/chat/run.sh cloud up -d --no-deps api` 恢复原挂载，再执行 `bash scripts/runtime-m1/run.sh stop m1-runtime m1-broker`。保留所有数据卷和M1产物；不执行 `down -v`、不删除凭证、不停止整台ECS。回退方案未在本轮演练。

仍未验证：每用户独立VM、完整Runtime最终选型、运行中故障checkpoint恢复、幂等提交、取消、事务状态库、多用户Runtime、完整安全面、备份和容量。M0-B云VM / 正常报价及M1原清单的memory等工作保持未完成；本轮限定交付通过不关闭原阶段全部gate。
