# Hermes 独立网页试玩

2026-10-30；状态：进行中。用户要求独立于现有调试流程，使用 `deepseek-v4-flash-0731`，提供网页地址。

Hypothesis：固定上游镜像配合独立 home、container、网页端口及模型代理，可提供不改动 E04–E06 状态的试玩入口。
成功条件：指定模型真实请求成功，网页 HTTP 200，独立 workspace / memory / session，无实验目录挂载。
停止条件：模型不可用、需要其他凭证、端口冲突或不能维持数据隔离。
投入边界：本机独立试玩；模型调用独立上限50（包含验证请求），不沿用既有实验计数；无真实服务连接或外部消息。

独立 home：`work/hermes-playground/`；trusted proxy：loopback 9148；目标网页：loopback 9149。真实 provider key 仅代理内存持有，不挂载到试玩 container。上游镜像沿用固定 digest 84b4ad58…，不修改源码。

## 本轮结果

- 网页已启动：`http://127.0.0.1:9149/chat`，curl 无代理检查 HTTP 200；浏览器 Dashboard / Chat 导航可见。
- container `hermes-playground` 仅挂载独立 home，`hermes-playground-web-edge` 仅转发本实例网页，宿主仅 loopback 9149 暴露；原9131、9152、9153实例未停止或修改。
- 模型配置为 `deepseek-v4-flash-0731`，独立代理9148，计数1/50。真实最小请求返回403 `AllocationQuota.FreeTierOnly`：免费额度耗尽且账号开启仅免费额度。模型聊天 gate 未通过；未自动更换模型或修改阿里云计费开关。
- 状态：待验证（网页可用，模型调用受provider额度配置阻塞）。待用户处理指定模型额度后再验证聊天。没有运行完整上游测试。
- 单独停止网页：`docker stop hermes-playground-web-edge hermes-playground`；代理PID记录于 ignored evidence/hermes-reuse/playground/proxy.pid，仅按该PID停止，不能使用全局 stop/pkill。
- 补充：已仅在试玩 container 内启动默认 profile 的 s6-supervised gateway；浏览器刷新确认 `Gateway Status: Running`。Chat 页面已显示指定模型。UI 端到端模型回复仍受上述403阻塞。

## 用户截图后的纠正

用户截图明确显示 `deepseek-v4-flash-0731` 剩余1M、已开启、到期2026/10/31。此前将API错误直接解释成当前控制台账号额度耗尽不充分，撤回该结论。

独立代理无代理复测仍返回403 `AllocationQuota.FreeTierOnly`（累计2/50）。请求model与截图逐字相同；接入域名dashscope.aliyuncs.com属于北京，匹配截图cn-beijing。凭证来源是既有LIA数据库的qwen provider key；尚未核实该key与截图中的主账号/业务空间对应关系。现阶段只能确认“现有key调用该模型被服务端以额度规则拒绝”，不能确认真实根因。不更改用完即停开关。

官方核查：https://help.aliyun.com/zh/model-studio/regions 、https://help.aliyun.com/zh/model-studio/new-free-quota/ 。各模型/快照额度独立，额度开通可能有生效延迟；这些是候选解释，不作为本次已证实原因。

## 模型搜索修复

用户搜索qwen3.8-27b无结果，发现试玩proxy把所有GET均返回计数对象，缺失OpenAI兼容的/v1/models。已仅修复playground-proxy.py：模型列表读取真实上游catalog，健康计数保留/与/health；聊天模型允许该catalog内的用户选择，仍共用试玩独立50次硬限。仅重启试玩proxy，计数未清零，现有实验代理与container未动。

真实catalog GET200，共184条，含qwen3.8-27b与deepseek-v4-flash-0731；浏览器picker载入172条（Hermes自身过滤），输入qwen3.8-27b后显示对应按钮。未点击Switch，不改变当前模型。该验证不消耗推理调用，不证明模型实际回复成功。py_compile通过。直接无浏览器认证请求picker REST返回401，后通过浏览器会话验证。

## P02 · 网页聊天连接修复（2026-10-30）

用户明确要求修好网页并能实际对话。状态：进行中。
Hypothesis：macOS bind mount 的 Python stat 报 home owner=501，而 gateway/TUI 运行 uid=0，导致 private socket discovery 以 unsafe_control_path 拒绝；改用本实例独立 Docker volume，保留原数据并统一 volume owner，可恢复连接。
成功条件：bootstrap成功且网页实际发送消息并收到模型回复；模型若拒绝，保留真实错误继续在已有授权内排查。
停止条件：需要新凭证、提高50次预算或更改用户指定模型/计费开关；不擅自扩大边界。
投入边界：仅重建试玩两容器，原容器与 bind 数据保留回滚；其他实例不动，模型预算沿用50次、不清零；不修改上游安全检查。
执行前证据：bootstrap报 gateway inaccessible: unsafe_control_path；Python os.stat(/opt/data).st_uid=501、os.getuid()=0。截图队列2条，未证明模型调用。
