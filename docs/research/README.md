# Research 文档职责

本目录保存外部事实、来源、核查日期和证据边界，是“**外部世界目前能确认什么**”的来源。

## 阅读入口

- [Meta Muse 整体系统架构研究](meta-muse-architecture.md)：官方披露、工程推断与未知项。
- [How Muse's memory really works](muse-memory-mechanism.md): from the originals in the owner's Muse VM (system prompt, docs, muse.db schema, real memory files); every point tagged by evidence level, unknowns listed (2026-12-08).
- [Personal agent landscape 2026-11](personal-agent-landscape-2026-11.md): what Muse, Dots, Duet, Cue, Instinct and Today do (facts, secondary sources).
- [Per-user cloud environment survey](per-user-environment-survey-2026-11.md): how Manus runs sandboxes (first-hand), E2B runtime, CubeSandbox, OpenSandbox, Kubernetes agent-sandbox, China sandbox services, cost per user (2026-11-05).
- [Open-source copies of Muse: desk review](muse-clone-repos-2026-11.md): nanoMuse, open-muse, OpenMuse, open-instinct, personal-agent-computer, open-duet; scores against the Muse standard (2026-11-05).
- [Chinese consumer services that offer agent interfaces](china-service-agent-interfaces.md): Luckin, Meituan, DiDi, Alipay, maps, WeChat and others; first pass for N11, not yet checked against vendor pages (2026-11-05).
- [GUI agents and platform openness](gui-agents-and-platform-openness.md): the Doubao phone case, Amap MCP, what was not found (2026-11-05).
- [Web search APIs](web-search-apis-2026-11.md): DeepSeek Search, Baidu AI Search, Zhipu, Alibaba IQS, Bocha; prices from official pages, cost at pilot size, what no source tells us (2026-11-09).
- [参考产品概览](reference-products.md)：Muse、Instinct 与外部集成路径。
- [Personal agent scale and cost](personal-agent-scale-and-cost.md): public usage, funding and pricing data for Muse, Today AI and Qwen (2026-11-04; partly to be verified).
- [Reminder channels a web app can use](reminder-channels-2026-11.md): phone call (not open to individuals, ¥0.11 per minute), alarm (native App only), Apple Calendar by subscription link (one-way); nothing tested (2026-11-16).
- [Apple Calendar and Reminders forms](apple-calendar/README.md): the rows of the event and reminder forms from the owner's screenshots, what we keep and leave out (2026-11-16).
- [Today: how it writes to Apple Calendar and Reminders](today/2026-11-16-calendar-write/README.md): through the user's Mac, preview before every write, read-back after; the owner's test (2026-11-16).
- [Hosting after the trial credit](hosting-renewal-2026-12.md): what the host must do (in Muse and agent terms), the three filings (ICP filing, ICP licence, generative-AI registration), host options and prices, decision deferred (2026-12-05; prices third-party).
- [成都 AI 初级岗位市场扫描](chengdu-ai-junior-jobs-2026-12.md): BOSS直聘, Chengdu, under 3 years' experience, about 350 posts by keyword (AI, 大模型, 算法, Agent, AIGC); three tiers, Agent roles, big-company roles, red flags; top pages only (2026-12-20).
- [Model pricing for the pilot](model-pricing-2026-11-04.md): DeepSeek Flash price list as pasted by the owner, token measurements from N09 and the per-message cost estimate (2026-11-04; Bailian price not yet seen).

## 本目录负责

- 官方文档、公开产品资料、源码与版本能力的调研记录。
- 每项事实保留来源、核查日期和“能证明 / 不能证明”的范围。
- 将尚不确定的问题交给 experiments 验证。

## 本目录不负责

- 不把厂商宣传当作本项目已经实现或验证的能力。
- 不决定项目最终采用哪条路线；路线试验归 [experiments](../experiments/README.md)，正式选择归 [ADR](../decisions/README.md)。
- 不维护交付进度或产品验收结果。

