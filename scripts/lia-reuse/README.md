# LIA 本地验证入口

仅用于 `personal-agent-lia` 独立本地栈。固定源码与实际结果见 [交付记录](../../docs/delivery/lia-reuse-spike.md)。不读取原项目真实账号或模型凭证，不启动云资源。

从项目根目录复现（先取得固定源码）：

```sh
git clone --depth 1 --branch v4.1.0 https://github.com/jgouviergmail/LIA-Assistant.git work/LIA-Assistant
python3 scripts/lia-reuse/prepare.py
sh scripts/lia-reuse/compose.sh build web
sh scripts/lia-reuse/compose.sh build api
sh scripts/lia-reuse/compose.sh up -d postgres redis mail api web
```

`prepare.py` 保留既有 `.env`，新建时随机生成 secrets、权限 0600；不配置 provider key。仅生成独立 Dockerfile 副本和 Compose overlay，上游 tracked 文件保持原样。副本保留依赖 hash 验证，将 Debian/PyPI 下载改为可连接的 HTTPS mirror，前端仅构建期 Node heap 提高到 4 GiB。基础镜像、源码和锁文件不变。

入口：`http://localhost:3090/zh`；API：`http://localhost:8090/ready`。数据库无 host 端口。SMTP capture 的 HTTP 端口 8026 仅 loopback，用于脚本验证合成邮件；邮件正文只存 capture 进程内存，不记录日志、不转发。

验收脚本（实际结果分阶段执行，避免误把未执行项当通过）：

```sh
python3 scripts/lia-reuse/acceptance.py setup
python3 scripts/lia-reuse/acceptance.py resources
python3 scripts/lia-reuse/acceptance.py schedule
# 关闭测试页面，观察首个两分钟提醒，然后在后两项触发前重启：
python3 scripts/lia-reuse/acceptance.py observe-offline
sh scripts/lia-reuse/compose.sh restart api web postgres redis
# 等重启后的提醒到期并给调度最多 60 秒窗口：
python3 scripts/lia-reuse/acceptance.py verify
python3 scripts/lia-reuse/acceptance.py cleanup-check
```

`setup` 只创建两个合成测试用户和一个 operator admin，保留已有账号文件中的随机密码；成功后不要重复执行 setup。随机密码、cookies 保存在 ignored `work/LIA-Assistant/.local-spike/`，不进入报告；验证邮箱后用上游 admin API 启用，不能当作真实邮箱投递/朋友独立注册的证据。

结果追加到 ignored `docs/delivery/evidence/lia-reuse/api-checks.json`。结构化接口录入只能证明持久化、归属和调度，不能代替自然语言理解、跨聊天召回或手机 push 的实际验证。

停止测试栈、保留数据：`sh scripts/lia-reuse/compose.sh stop`。继续运行：`sh scripts/lia-reuse/compose.sh start`。不要对既有其他项目执行清理；本流程不删除 volume。


E04：`e04-probe.py` 用已有合成账号执行真实聊天并保存前后任务列表，每次聊天可能多次计费，请先登记预算。`e04-failure-guard.patch` 只适用于固定上游版本，可用 `git apply --check` 后应用；重新构建API才会持久进入镜像。`e04-offline-test.py` 在API容器的 /app 下运行，验证失败不会调用回复模型，共13项，不代表任务创建验收通过。详见E04交付记录。
