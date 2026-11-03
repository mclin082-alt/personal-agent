# ADR 0003 · 单用户独立VM可行性部署

状态：Accepted（限本轮实验部署）。日期：2026-10-28。延续ADR 0002的独立runtime边界，不决定完整runtime最终选型。

## Context与Decision

用户要求先验证独立个人VM，验收后节省停机。采用共享LibreChat身份与历史、单用户独立ECS内的broker和受限runtime，通过VPC私网TLS连接；bridge token与可信owner双层检查，执行区不持有模型key。保留原共享M1 demo。

## Alternatives与证据

共享宿主容器已有M1证据，但无法提供本轮独立实例证据。常驻调度器与自动启停需独立验证，本轮暂缓。host TCP forward尝试失败后停用；最终采用精确宿主路由直连私网TLS。来源IP过滤在Docker转发条件下返回403，改为入口token鉴权并保留broker owner检查。

[VM01实验](../experiments/VM01-personal-vm.md)保留失败过程；[交付](../delivery/personal-vm-vm01.md)记录实际任务、下载、正常重启及节省停机证据。

## Consequences与Revisit

独立计算边界与完成任务持久化已取得单用户证据。当前IP、owner和证书配置面向两台实验机器；后续需环境注册、证书更新、自动调度、可靠恢复、双用户隔离和用量控制。VM停机后不能接新任务，保留磁盘有持续费用。扩展用户或进入真实业务前重审，不能据此关闭M1全部gate。
