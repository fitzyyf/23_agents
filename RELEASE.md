# 发布与升级规范

本仓库的唯一版本规则。发布脚本按本规范实现，见 `scripts/release.sh`。

## 1. 版本号

| 项 | 规则 | 依据 |
|---|---|---|
| 唯一来源 | `package.json` 的 `version` | 安装器运行时读它写入目标项目 `.fxcode/install.json`（`harness/src/install.mts:261`） |
| 格式 | `x.y.z`，遵循 SemVer 2.0.0 | https://semver.org/lang/zh-CN/ |
| Git tag | `<版本>` 本身（即 `x.y.z`），附注 tag，如 `1.1.0`，不带前缀 | 一版本一 tag，不重复；tag 名与版本号完全一致 |
| 其他位置 | 不手工改版本号。`harness/dist/` 是构建产物，不嵌版本号；已接入项目的 `install.json` 在重跑安装器时更新 | 已核对 `grep 1.0.0 harness/dist/` 无命中 |

## 2. 升级判定

| 级别 | 本仓库的判定 | 示例 |
|---|---|---|
| MAJOR | 已接入项目按旧用法会失败：安装器文件清单变化导致旧流程无法升级，或 gate/hook 协议不兼容 | 卸载保护路径改名、证据格式重定义 |
| MINOR | 新增能力且向后兼容：新技能、规格新增阶段或产物、脚本新子命令 | 引入 reframe 技能、新增 release 脚本 |
| PATCH | 缺陷修复、文档勘误，不改行为 | 脚本报错文案修正 |

## 3. 发布流程

发布 = 一个提交 + 一个附注 tag。提交、打 tag、推送全部由项目负责人 23.yyf 执行；脚本与 Agent 只做预检和打印命令，不执行任何 git 写操作。

| 步骤 | 命令 | 执行者 |
|---|---|---|
| 1 预检 | `sh scripts/release.sh check <版本>` | Agent 或人 |
| 2 写版本号 | `sh scripts/release.sh bump <版本>`（内含同款预检） | Agent 可执行，只写 `package.json` |
| 3 核对改动 | `git status --short`，确认无无关文件 | 23.yyf |
| 4 提交并打 tag | 脚本打印的 `git add` / `git commit` / `git tag` 命令 | 仅 23.yyf |
| 5 推送 | 两个远程都要推：`git push gitee main --follow-tags` 和 `git push origin main --follow-tags` | 仅 23.yyf |

预检内容（不通过即退出码 1，不写任何文件）：

1. `npm run typecheck` 通过。
2. `npm test` 通过。
3. 版本号合法且大于当前版本。
4. tag `<版本>` 不存在。

## 4. 已接入项目升级 fxcode Spec

升级 = 重跑安装器（入口见 `skills/fxcode-spec/SKILL.md`）。安装器按文件归属决定覆盖（`harness/src/install.mts:227-240`）：

| 归属 | 文件 | 升级行为 |
|---|---|---|
| 安装器拥有 | `.fxcode/` 下 CONTRACT.md、START.md、issue.md、agent-template.md、SPEC-protocol.md、gherkin.md、dev-team.md、intake.md、install.json（写入新版本号）、gate.mjs、hook-protocol.mjs、test-reporter.mjs、center.mjs、team-terminal.mjs、task.example.json、pre-commit、roles/*.md、templates/**、docs/README.md 及 docs 子目录占位 | 内容有差异就覆盖 |
| 入口 entry 文件 | 按 `--agent` 写入的宿主入口：AGENTS.md、CLAUDE.md、GEMINI.md、`.cursor/rules/fxcode.mdc`、`.github/copilot-instructions.md` 等 | 首次安装写入；已存在且内容不同的不碰，报告给出提示 |
| 项目自有 | `.fxcode/task.json`、`center.json`、`evidence/`、`board.log`、`features/`、`cards/` | 不碰 |

## 5. pstack 技能集升级

| 操作 | 命令 |
|---|---|
| 比对上游 | `node scripts/pstack-sync.mjs check` |
| 拉取 | `node scripts/pstack-sync.mjs pull` |
| 装机 | `node scripts/pstack-sync.mjs install` |
| 一键 | `node scripts/pstack-sync.mjs upgrade` |

新增技能：先在 `skills/pstack/skills.lock.json` 的 `skills` 数组加名字，再跑 `pull`。`install` 不覆盖 `~/.claude/skills/` 中已存在的同名技能。
