# Personal Agent · Chat

部署方式：固定官方镜像 + 项目配置，不复制或修改上游源码；源码核查以 `work/LibreChat` 的固定 commit 为依据。未来改上游功能时再建立保留历史的 fork。镜像已有构建产物，本轮无需本机编译 monorepo。

本轮只提供账号、真实模型聊天和历史。登录邮箱作为账号名，普通自助注册关闭，邀请链接按邮箱绑定并由用户自设密码。邀请工具不自动发邮件，也不代联系朋友。

## 本地合成验收

```bash
node app/chat/prepare.mjs --smoke
bash app/chat/run.sh smoke config --quiet
bash app/chat/run.sh smoke up -d --wait
node app/chat/smoke.mjs
bash app/chat/run.sh smoke stop
```

合成环境单独项目、数据库、数据卷和随机秘密。它验证登录、隔离与恢复；不代表真实模型或云部署通过。访问 `http://localhost:3081`。

## 真实模型配置

```bash
node app/chat/prepare.mjs
python3 app/chat/configure.py
```

请本人在可信终端隐藏输入 key。Base URL 从百炼对应地域 / 业务空间复制，不能混用其他地域的 key。默认模型 `qwen-plus` 为可调整候选，真实开通与调用尚待验证。

官方依据（2026-10-26 核查）：https://help.aliyun.com/zh/model-studio/beijing-access-information 。存量 DashScope 域名仍有兼容入口，新业务空间可使用专属域名。

不输出 `.env`、完整 compose config / inspect、邀请链接、数据库内容或原始运行日志。应用文件日志用 tmpfs、容器日志关闭；敏感日志行为仍需通过合成 canary 验证后才能用于真实授权。不要把 secrets 上传聊天或普通文档。

云部署配置、邀请和验收结果持续补充，进度见 `docs/delivery/cloud-chat-c01.md`。停止使用 `stop`，不要用 `down -v` 删除数据卷。

也可运行 `node app/chat/setup.mjs`，本人在 `http://localhost:3090` 的短时表单输入。该页只监听本机，成功后关闭服务；无需通过聊天提供 key。配置页测试使用 `node app/chat/setup-test.mjs`，只写一次性临时文件。

## 云端部署顺序

将无凭证源码包放入已有 ECS 的独立目录，校验包 SHA-256；生成本机私有配置并通过安全文件通道提供到目标机器。配置 `CHAT_DOMAIN`、同源 HTTPS 地址和千问模型字段后，执行：

```bash
node app/chat/domain.mjs <hostname>
python3 app/chat/preflight.py cloud
bash app/chat/run.sh cloud config --quiet
bash app/chat/run.sh cloud up -d --wait
node app/chat/invite.mjs cloud <email>
```

若宿主机没有 Node，prepare / domain 可用固定官方镜像临时运行；不为配置脚本安装另一个 runtime。邀请工具生成本机私有文件，不自动发邮件。真实 key 不能放在命令参数或普通源码包中。`run.sh` 在真实部署缺少模型授权时拒绝 `up`。

本轮未初始化父目录 Git；固定镜像和带 SHA-256 的无凭证部署包提供当前配置版本基线。
