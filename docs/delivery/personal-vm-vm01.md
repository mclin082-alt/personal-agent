# VM01 · 独立个人 VM 可行性验收

日期：2026-10-28。当前：任务包①已完成，独立VM验收通过，已节省停机。实验过程和失败保留在 [VM01 ledger](../experiments/VM01-personal-vm.md)。

## 本轮范围

复用原 LibreChat v0.8.8 ChatUI 和固定 runtime 镜像，为一个已绑定用户增加独立 ECS。完成一个合成报告任务、查询和下载，验证完成结果及文件在 VM 重启后保留，最后进入节省停机。自动唤醒、调度器、浏览器、memory、双用户和真实订单均不在本轮。

## 已验证

| 检查 | 当前证据 |
| --- | --- |
| 独立实例 | 用户通过原账号试用入口创建第二台香港2核4GiB ECS、Ubuntu22.04、40GiB系统盘；原共享ECS仍运行 |
| 固定镜像 | registry拉取未完成后，经私网导入原容器实际image ID，与既定digest一致；传输前后SHA256一致 |
| 可信链路 | 原API经VPC私网TLS访问新broker；服务端证书校验开启；不受信证书拒绝 |
| 鉴权 | 私网TLS入口匿名401、错owner403、正确owner查询200；预检不创建任务、不调用模型 |
| 基本执行隔离 | runtime UID1000、无MODEL_API_KEY、无BRIDGE_TOKEN、无模型配置文件；只接internal执行网；未完成全面安全审计 |
| ChatUI接入 | 新增 `VM01Runtime / vm01-agent`，原Qwen/M1入口保留；仅重建API，原env、cloud YAML和M1 YAML hash一致 |
| 真实执行 | 一次网页提交，接受后关闭网页；原任务最终complete，4次真实模型调用、读取数据→计算→写报告三步，合成总额50 CNY |
| 实际下载 | 原会话代码块下载文件329字节；云端报告328字节，精确多一个末尾LF，其余字节一致 |
| 重启保留 | boot ID变化、三个容器自动启动；同任务complete，调用数仍4，报告和artifact哈希均不变；两次实际下载逐字节相同 |
| 节省停机 | 控制台选择节省停机并核对最终已停止；原共享ECS运行，磁盘保留 |

云端报告SHA256：`5bc25188b0b10c1a502aa8c626302a0ce2ae68b0d4357286cb9d62186b7ddb50`。
实际下载SHA256：`783d00c97b05eb5e4cf44d0b8041b9be817215d1388f0aec20b3f8f47d2f3bc8`。

## 部署与恢复位置

- 本地源码：`scripts/personal-vm/`；运行参数、密钥和部署包保存在ignored `private/`，不得提交。
- 新VM部署根目录：`/root/personal-agent-vm01`。broker状态、workspace、TLS和独立token位于 `scripts/personal-vm/private/`。
- 原共享平台根目录：`/root/personal-agent-chat`。新ChatUI配置、bridge token和公共证书位于独立的 `scripts/personal-vm/private/`；不覆盖原配置。
- `vm01-route.service` 在两台宿主机分别提供单个目标的/32路由，绕开Docker网段与VPC重叠；没有重启共享Docker或修改其地址池。
- TLS ingress只绑定新VM私网18443，持有独立bridge token并前置鉴权；broker再次校验可信owner。执行容器不持有这些凭据。
- 证书有效期30天，后续使用需在到期前安全更新并同步公共证书；本轮不提供自动续期。

## 成本证据边界

账号试用规则允许多台，须从“创建试用ECS”入口创建。控制台显示两台运行时合计0.611元/小时，小时抵扣上限0.833元；首次新实例创建前已用17.446元，收尾恢复控制台时已用24.412元。这是账号整体试用消耗，不归因于本次任务或模型，不代表现金扣款。逐项账单100%抵扣率尚未核查。

正常目录价：个人VM计算0.2765元/运行小时，系统盘0.02916元/保留小时；模型、流量另计。节省停机后仍保留磁盘费用。跨对话中断期间没有自动停机，不能将本轮运行时长当作按需调度已实现。

## 回退与本地检查

恢复原M1 ChatUI：在共享平台执行 `bash scripts/runtime-m1/run.sh up -d --no-deps --pull never api`。保留Mongo、原聊天、原M1状态及新VM文件。新VM通过云控制台节省停机，不执行 `down -v`、删除磁盘或释放实例。

本地已通过：`node scripts/personal-vm/config-check.mjs`、`node scripts/personal-vm/prepare-test.mjs`、新增Node脚本语法与shell语法检查、`git diff --check`。这些不替代上方实际云端证据。

## 验收证据与当前使用状态

本地ignored证据：`docs/delivery/evidence/vm01/` 内的 `report-before-reboot.png`、`report-after-reboot.png`、`server-before-reboot.png`、`server-after-reboot.png`、`economical-stop.png`，以及 `download-before-reboot.json`、`download-after-reboot.json`。云端private目录保留 `before-reboot.json` 与 `after-reboot.json`；凭证不进入证据文档或Git。

VM01入口在停机期间不可执行新任务；启动该实例后，restart policy与路由service恢复服务。原ChatUI、Qwen与M1入口继续运行。当前证据只覆盖正常重启后的已完成结果，未测试执行中崩溃恢复或StopCharging后再次启动。

按当前目录价，停机留盘30天约20.9952元，实际现金账单与试用逐项抵扣未核查。自动唤醒和空闲停机尚未实现，下次使用需手动启动。公网IP再次启动可能变化；当前服务链路使用固定私网IP。
