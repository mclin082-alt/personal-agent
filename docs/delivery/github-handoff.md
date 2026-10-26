# GitHub 交付与云端接手

日期：2026-10-27。用户授权：将当前项目上传 GitHub，为睡觉时继续开发准备。
仓库：<https://github.com/mclin082-alt/personal-agent>，private，默认分支 `main`。

## 上传范围

- 项目源码、配置模板、README、AGENTS.md 及 product / experiments / research / decisions / design / delivery 文档。
- `.env`、`private/`、`secrets/`、`work/`、依赖、日志与部署压缩包由 `.gitignore` 排除。
- `docs/delivery/evidence/` 原始证据和截图仅留本地，避免带入账号或控制台信息；历史文档中的证据引用保留，因此 fresh clone 中这些链接不可用。云端 agent 应将其视为历史执行记录，不能声称已重新核查缺失附件。
- LibreChat 源码未复制进仓库；本地 `work/LibreChat` 仍作为独立 checkout 保留。

## Cloud 接手

先读根目录 `AGENTS.md`、`README.md`、`docs/product/prd-v0.1.md`、`docs/delivery/implementation-plan.md`，再读当前任务对应 ledger。

需要上游源码时，按 `docs/delivery/foundation-d01.md` 获取 LibreChat `v0.8.8`，核对 commit `e8f3be08623663d4ad7f7241e693c94469b63bb0`；不要将该版本自动升级。`work/` 保持 ignored。

当前脚本有 Docker、Playwright、本机依赖路径和操作员环境要求；fresh clone 不等于已具备这些条件。Cloud environment 需要另行配置并执行必要检查。真实模型、云资源、登录与部署都依赖单独授权的环境配置，GitHub 不含生产凭证。

上传仓库后，还需选择 GitHub repository 创建 / 发布 Codex Cloud environment，并发送有范围与验收条件的具体任务。本次 GitHub 上传不代表已启动夜间任务，也不代表 Cloud environment 已通过验证。

## 交付状态

GitHub 上传已完成：首次提交 `24bd9fb` 已成功 push 至 `origin/main`，GitHub 页面已确认 Private；Cloud environment 尚未配置。

## 本次检查

首次提交前扫描候选文本中的常见 provider key、私钥、JWT、手机号和 cookie 形式，未发现匹配；secret assignment 命中经核查为合成 fixture 或变量引用。确认暂存区无 `.env`、private、work 或 evidence 文件。规则扫描存在覆盖边界，不构成完整安全审计。

本次只整理版本控制与交付文档；未修改应用逻辑，未调用模型、下单或变更阿里云服务，未重跑业务验收。
