# Design 文档职责

本目录描述当前目标系统如何实现，是“**已确定的要求准备怎样落地**”的来源。

## 本目录负责

- [system-architecture.md](system-architecture.md)：平台整体架构、容量目标、个人环境生命周期、部署与扩容边界；当前为草案。
- [technical-design.md](technical-design.md)：瑞幸 v0.1 业务组件、数据流、接口、持久化与恢复，承接平台架构。
- `security-design.md`：资产、信任边界、威胁、控制和验证要求。
- 明确区分建议方案、已实现边界与验证状态。
- 在 ADR 接受路线后同步目标设计；实现发现偏差时记录并回到 experiment / ADR。

## 本目录不负责

- 不定义产品验收目标，不保存每次失败尝试，不替代代码或部署证据。
- 平台草案可以记录已确认的目标、职责和待决项；具体候选路线的尝试放入 [experiments](../experiments/README.md)，不提前画成既定实现。

