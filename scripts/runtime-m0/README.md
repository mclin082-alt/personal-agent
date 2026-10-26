# M0 · 最小独立 runtime 实验

仅用于 M0 路线验证，不作为生产服务。固定 LibreChat 镜像中的 LangGraph 预置Agent运行在独立非root、read-only、internal-network容器；真实模型Key只由可信broker读取现有 `app/chat/.env`。本轮采用三项文件 / 计算工具，无浏览器、任意Shell、品牌凭证或外部写操作。

独立项目 `personal-agent-m0`，仅绑定localhost 3085（LibreChat）、3095（可信broker），不操作C01 / D01容器或数据。runtime和broker之间用独立实验token，LibreChat后端以管理员配置的可信user header确认归属。

## 一次干净复现

要求：已有Docker、固定镜像、项目原有千问安全配置和本机bundled Playwright。无需安装新依赖。首次运行：

```sh
node scripts/runtime-m0/prepare.mjs
docker compose --env-file scripts/runtime-m0/private/experiment.env -f scripts/runtime-m0/compose.yaml up -d --pull never
node scripts/runtime-m0/smoke.mjs
docker compose --env-file scripts/runtime-m0/private/experiment.env -f scripts/runtime-m0/compose.yaml stop
```

smoke生成独立合成账号并在本机Chrome验证实际聊天界面；账号仅保存在ignored的private/qa.json，不输出密码或邀请token。脚本当前按一次干净实验设计；已有实验owner存在时不要直接反复生成新账号。需要重新初始化时，先停止且确认只处理本实验的Mongo / state / workspace，再单独安排合成数据重置，不删其他项目数据。

模型调用预算：可信broker持久记录全实验至多12次、单任务至多6次、每次最多1024输出tokens，runtime同时一次只领一个任务。该预算不约束其他应用或云端千问使用。超额会拒绝推理，不自动重试。

产物：`docs/delivery/evidence/m0/summary.json`、UI截图及模型生成的 `report.md`。完整范围与不足见 [M0交付](../../docs/delivery/runtime-m0.md)。

## 明确限制

- 单个执行容器，仅绑定首个实验owner；不是双用户环境管理，也不是已通过的每用户云VM。
- broker JSON原子写仅用于单进程spike；重启恢复已完成结果，不恢复运行中Agent checkpoint。
- 文件工具只操作固定合成数据 / report.md；没有通用文件权限系统。正式安全broker、审批、工具出站代理和接管仍需开发。
- 兼容endpoint返回任务接收确认；当前LibreChat不会自动显示后续结果，需要M1任务事件 / UI适配。
- 本地API使用HTTP和非secure cookie，仅限localhost实验，不作为云部署配置。
