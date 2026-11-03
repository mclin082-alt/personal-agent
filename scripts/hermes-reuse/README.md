# Hermes 本地验证脚本

结果与版本以 `docs/delivery/hermes-reuse-spike.md` 和 `docs/experiments/Hermes-reuse.md` 为准。使用固定 checkout 的 PM Python，设置独立 HERMES_HOME、HERMES_RUNTIME_DIR、PYTHONPATH 后运行；未修改上游源码。

- `probe.py`：早期 AIAgent 验证；优先用后续正式gateway。
- `offline.py`：原版memory/cron跨进程持久化。
- `cron-probe.py`：no-agent定时脚本与独立tick。
- `model-proxy.py`：仅loopback9131，可信侧从本机LIA配置加载key到内存；只允许qwen3.8-flash，模型调用硬限。`HERMES_ATTEMPT`选择独立证据目录，`HERMES_REQUEST_LIMIT`设置本轮已授权上限（默认20）；同attempt重启继续原计数。所有主模型、辅助模型、失败请求均计数。
- `gateway-probe.py`：正式gateway loopback9132合成请求；可用第二参数传入本地合成prompt文件，不传入真实用户资料。API认证key在ignored本地env读取。
- `idempotency-e04.py`：同key并发/重放验证；response ID每个HTTP不同，用durable admission唯一性和结果核对。
- `schedule-e03.py`：独立到期模型任务fixture，不能替代自然语言创建验收。
- `check-e04.py`：对真实cron store、execution ledger、产物及30调用上限做断言。

实验gateway使用 `work/hermes-state/e03/`，E04沿用其数据验证重启。模型proxy为临时本地验证设施，不代表生产出站控制；本机同用户agent可访问本机资源，未进行安全多租户验收。结束后停止本轮进程，保留独立测试数据和失败历史。不要运行时输出任何真实credential。


后续E05/E06：prepare-isolation.py/isolation-up.py准备两个独立tenant；check-isolation.py做API/文件/网络负例；tenant-probe.py调用本人memory与school-mcp.py合成服务。model-relay.py为可信sidecar，模型固定上游转发与主机loopback API入口；tenant只能访问模型入口，不能访问relay bridge管理入口。

google-calendar-readonly.py是本轮测试侧的最小只读OAuth adapter，非Hermes上游内置能力。先--self-test；本人创建Desktop client并提供本地路径后用--client-json PATH开启loopback callback（URL保存到私有vault，不打印）；授权成功后--read-calendars只报告成功与数量，--serve-readonly启动可信只读bridge。真实client/token仅放ignored secrets目录，不能复制到tenant volume或提交Git。当前只有calendarList读取入口，尚未实际OAuth/读取；events scope已限定为只读，events工具尚待接入。

E06真实只读链路已验证：Google OAuth/refresh/API、Hermes MCP计数返回、B拒绝401与写方法405；累计46/50次调用。详见docs/experiments/Hermes-reuse.md。
