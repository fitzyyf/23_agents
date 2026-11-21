# F-002 Hook 覆盖与 SPEC 执行说明

- AC-001：安装 Codex、Claude Code、Cursor、Gemini CLI、GitHub Copilot、OpenCode 的项目级 Hook。按实际支持能力登记。
- AC-002：没有评审或红证据时，按宿主协议拒绝受控编辑。校验通过时放行。
- AC-003：区分已配置、已收到事件和授权状态。宿主未加载时直接运行同一校验。
- AC-004：重装不重复注册。配置冲突时保留项目原文件。Git Hook 独立安装。
- AC-005：SPEC 明确各阶段职责、输出、放行条件、不适用项和失败处置。
