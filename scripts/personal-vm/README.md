# VM01 独立个人 VM 操作入口

2026-10-28：任务包①可行性验证通过，当前已节省停机，40GiB磁盘与任务数据保留。原共享ChatUI继续运行。[验收与费用边界](../../docs/delivery/personal-vm-vm01.md) · [实验记录](../../docs/experiments/VM01-personal-vm.md) · [ADR 0003](../../docs/decisions/0003-personal-vm-feasibility.md)。

## 当前部署

新VM根目录 `/root/personal-agent-vm01`，运行broker、受限runtime和TLS ingress三个容器。共享平台根目录 `/root/personal-agent-chat`，只增加独立ChatUI配置、bridge token和公共证书。跨机入口为私网TLS 18443；模型key仅新broker持有，runtime只接internal网络。原配置与M1状态保留。

此目录是本次两台机器的实验配置，私网IP与单用户绑定已固定；迁移时需重新核查VPC、路由、owner与TLS SAN。不要直接作为多用户资源管理器使用。

## 下次使用与验收

1. 在阿里云控制台启动新个人VM（实例身份见ignored `private/acceptance.json`），不要新建实例。节省停机后公网IP可能变化，私网IP保留；计算资源库存不足时可能启动失败。
2. Docker restart policy和 `vm01-route.service` 自动恢复容器和精确路由。证书有效期30天，到期前安全更新证书并同步共享API的公共证书；不要关闭证书验证。
3. 共享平台执行 `node scripts/personal-vm/cloud-preflight.mjs` 做不创建任务的TLS与鉴权检查。此检查只在VM运行时可用。
4. 原ChatUI选择 `VM01Runtime / vm01-agent`。旧任务在原会话查询；不要重新提交同一任务代替恢复。本轮已验证正常重启后的已完成结果和实际下载，没有测试执行中恢复或节省停机后的再次启动。
5. 用完在控制台选择“停止”与“节省停机模式”，核对最终标签。磁盘继续保留计费；系统内shutdown或普通停机不等于节省停机。自动唤醒与空闲停机尚未实现。

## 部署脚本与凭证边界

- `prepare.mjs` 在授权环境读取模型文件、生成独立token与可信owner绑定；`prepare-test.mjs` 只用合成值。
- `bootstrap.sh` 仅在新VM以root运行，准备权限、TLS与新机路由，启动两份Compose。使用已有固定image ID缓存时不重新拉取。
- `platform-route.service` 在共享机安装为 `vm01-route.service`；仅为新VM的/32目标提供物理网卡路由，避免Docker网段重叠。
- 仅将bridge token与公共 `server.crt` 安全传给共享平台。运行 `node scripts/personal-vm/attach-chat.mjs` 生成独立配置，再用 `bash scripts/personal-vm/chat-run.sh up -d --no-deps --pull never api` 应用。不要覆盖原env/YAML或重建Mongo。
- `private/` 为ignored敏感目录。不得打印expanded Compose、容器完整env、模型key或token，不得提交部署包和真实凭证。

## 检查与回退

本地：`node scripts/personal-vm/config-check.mjs`、`node scripts/personal-vm/prepare-test.mjs`。只检查合成配置，不调用真实模型或启动容器。

恢复原M1 ChatUI：在共享平台执行 `bash scripts/runtime-m1/run.sh up -d --no-deps --pull never api`。保留Mongo、原聊天和新VM数据。不执行 `down -v`、删除磁盘或释放实例。保持容器restart policy，以便VM启动后恢复服务。
