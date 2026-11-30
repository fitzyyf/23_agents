---
name: fxcode-spec
description: fxcode Spec 开发技能包。用户要求安装、接入、启用、升级、卸载 fxcode Spec 开发规范，或在已接入的项目里按 Spec 开发（P1 至 P8、红绿测试、阶段校验、Hook）时使用。
---

# fxcode Spec 开发技能包

本技能做三件事：把规范接入当前项目；项目接入后，指引按规范开工；成员给出 PRD、原型、需求清单或需求描述时，按需求接入整理后进入 P1。

## 一、已接入的项目

项目里有 `.fxcode/START.md` 时，已经接入。成员给出 PRD、原型、需求清单或需求描述时，按第二节处理。开工前读 `.fxcode/START.md`，规则全文在 `.fxcode/CONTRACT.md`。运行 `node .fxcode/gate.mjs status` 查看阶段。不要重复安装。

### 升级已接入的项目

用户说「升级」「升级 fxcode」「更新规范副本」「升级到最新规范」时，Agent 直接执行升级。对用户只回报结果，不要求用户运行命令、不说明调用细节。按第三节步骤 1、2 取包，再按步骤 3 确定宿主。用户没有指定宿主时，用当前 Agent 自身作为宿主。

Agent 调用安装包完成升级。安装入口：

- POSIX：`install.sh . --agent <宿主> --upgrade`
- Windows：`install.ps1 . -Agent <宿主> -Upgrade`

1. 用户要求升级时，Agent 直接执行。用户只要求预览时，加 `--check`。用户说「升级」但没有更多限定，按正式升级处理。
2. 检查报告的 `selfcheck` 和 `hints`。升级后 `selfcheck` 必须为 `passed`。
3. 同步技能副本。组队与派工技能（fxcode-team、fxcode-dispatch）由安装器写成项目级文件；正文放 `.fxcode/skills/`，九个工具目录用软连接指向正文。安装和升级一次装齐，不判断当前工具，不手工处理。本技能（fxcode-spec）是全局技能，安装器不写宿主技能目录：本机已安装 `fxcode-spec` 时，用安装包 `skills/fxcode-spec/SKILL.md` 覆盖对应宿主技能目录的副本（Claude Code 是 `~/.claude/skills/fxcode-spec/`）。升级报告的 hints 提示全局仍有旧版 fxcode-team 或 fxcode-dispatch 时，删除对应全局技能目录。把更新和跳过的技能列进回报。
4. 回报更新和补齐的文件。安装器保留任务配置、功能规格、证据文件和宿主配置。
5. 当前项目有阶段任务时，核对阶段证据。校验输入变化时，报告证据失效的位置。
6. 新版本增加 Hook 事件时，检查宿主配置。报告缺少的注册。重开会话后，核对实际触发记录。

规则：不执行 `git commit`、`git push`。升级后不重复安装。

## 二、需求接入（PRD、原型、需求清单、需求描述）

项目已接入，成员给出 PRD、原型、需求清单或一段需求描述时使用。规则全文在 `.fxcode/intake.md`。

| 成员给了 | 模式 |
|---|---|
| PRD 文件或链接 | A。`intake.md` 第 3 节 |
| 一句、几段描述，或只有功能名的需求清单 | B。第 4 节。清单逐条判断功能边界 |
| 已有 PRD 的新版本或补充 | C。第 5 节 |
| 原型（附带或单独给出） | 第 6 节。单独给出时，推断项只进疑点 |

1. 原件存入 `.fxcode/product/sources/`。不改原件。
2. 总管自己承担需求接入（spec-owner 已并入 总管）：按 `intake.md` 保存原件、写来源映射、拆功能、写 `need.md` 草稿。原型另写卡派给前端开发盘点，文件范围不重叠时可并行。
3. 疑点涉及业务口径时，另写卡派给领域专家提供口径与业务证据。
4. 疑点合并成一轮提问。最多 10 项，按影响排序，每项给选项和推荐。成员回「按推荐」时逐条写确认日期。
5. 疑点全部定案后，按 `intake.md` 第 8 节准备 `task.json`，运行 `node .fxcode/gate.mjs check p1`。
6. 当前还有未签字的功能时，新功能只进需求池，签字后再开 P1。

回报用户：功能清单和顺序；段落覆盖数（无去向必须为 0）；本轮疑点；下一步。

不写 AC、方案、代码。不把推断写进范围。不安排角色之间互相验证。

## 三、接入当前项目

目标项目是用户当前打开的目录。

### 规则

- 只向目标项目写文件。不修改本安装包。
- 不读取、不打印凭据。安装器不连接数据库。
- 项目已有的文件不覆盖。冲突时停止并报告。
- 不执行 `git commit`、`git push`。不改 Git 配置。
- 每步命令失败时，停止并把原文输出报告给用户。不自行换方法重试。

### 步骤

1. 确认环境。运行 `node -v`。版本须为 22 或更新。不满足时停止，告诉用户升级 Node.js。
2. 取得安装包。放在目标项目之外。本技能目录的上两级有 `install.sh` 时（即技能随完整仓库安装），以上两级目录为安装包。用户提供了本地路径时，用该路径。否则按下面的命令取包，每次都重新克隆，不用缓存，保证拿到最新版本。第一个成功的命令即为安装包。

   ```sh
   # 国内优先。每次重新克隆，不用缓存
   P="${TMPDIR:-/tmp}/23_agents"; rm -rf "$P" && { git clone --depth 1 https://gitee.com/fitzyyf/23_agents.git "$P" || git clone --depth 1 https://github.com/fitzyyf/23_agents.git "$P"; }
   ```

   若 Gitee 失败且 GitHub 也不可用，停止并报告两个命令的原文输出。不要换用其他地址。

   确认 `<安装包>/harness/dist/install.mjs` 存在。不存在时停止，告诉用户安装包缺少构建结果。
3. 确定宿主。你自己就是目标宿主。对照下表取 `--agent` 的值。无法确定时问用户一次。

   | 你是 | `--agent` |
   |---|---|
   | Codex | `codex` |
   | Claude Code | `claude-code` |
   | Cursor | `cursor` |
   | Gemini CLI | `gemini` |
   | GitHub Copilot | `copilot` |
   | OpenCode | `opencode` |
   | Grok | `grok` |

4. 预检，不写文件。在目标项目根目录运行：

   ```sh
   sh <安装包>/install.sh . --agent <宿主> --check
   ```

   Windows 运行 `& '<安装包>\install.ps1' . -Agent <宿主> -Check`。
   把识别出的语言、框架、数据库、计划写入的文件和 `conflicts` 告诉用户。`conflicts` 不为空时停止，等用户处理。
5. 用户确认后安装。去掉 `--check`，其他参数不变。用户明确要求 Git 提交校验时，加 `--git-hook`。
6. 读安装报告。要点：
   - `selfcheck` 必须为 `passed`。
   - `hints` 逐条转告用户。
   - 报告提示"已有 AGENTS.md（或 CLAUDE.md、GEMINI.md 等），安装器未修改"时，把提示里的那一行提议给用户。用户同意后再加入该文件。
7. 授权 Hook。告诉用户在宿主里允许项目 Hook。各宿主的授权方式以宿主文档为准。
8. 验证。运行：

   ```sh
   node .fxcode/gate.mjs selfcheck
   node .fxcode/gate.mjs hooks
   ```

   授权后重开会话，再运行 `hooks`。输出里出现你的宿主名和 `start` 时间，才算 Hook 已触发。未出现时，如实告诉用户"未验证触发"。
9. 回报用户：安装了哪些文件、提示了什么、Hook 是否已触发、下一步是读 `.fxcode/START.md`。

### 卸载已接入的项目

用户说「卸载 fxcode」「移除 fxcode 规范」时，按第三节步骤 1、2、3 取包和定宿主，然后：

1. 预览，不删文件：

   ```sh
   sh <安装包>/install.sh . --agent <宿主> --uninstall --check
   ```

   Windows 运行 `& '<安装包>\install.ps1' . -Agent <宿主> -Uninstall -Check`。
2. 读预览报告的三组清单：`deleted`（内容与安装包一致，正式卸载时删除）、`skipped`（`changed` = 有本地改动；`project-original` = 项目原有文件；`user-data` = `task.json`、`center.json`、`evidence/`）、`retained`（其余保留文件）。
3. 把 `skipped` 和 `retained` 里的路径给用户看。用户确认后正式卸载：

   ```sh
   sh <安装包>/install.sh . --agent <宿主> --uninstall
   ```

4. 验证：`.fxcode/` 只剩用户数据和有改动的文件；项目入口文件（CLAUDE.md 等）里「开工前读 .fxcode/START.md」一行由用户决定去留。
5. 回报用户：删除了多少文件、保留了什么、遗留的手工清理项。

规则：卸载只删与安装包内容完全一致的文件。项目数据、阶段证据、有本地改动的文件一律保留。不执行 `git commit`、`git push`。

### 安装后

- 开工前读 `.fxcode/START.md`。规则全文在 `.fxcode/CONTRACT.md`。
- 需要开发时，在 `.fxcode/task.json` 配置任务。示例见 `.fxcode/task.example.json`。
- 不要把 `.fxcode/evidence/` 下的内容当作可手工编辑的文件。

### 表达与 P5 规则

```text
事实 ──可画图?── 是 → 先画图
                 否 → 先列表
图/表 ─────────→ 文只写约束
```

| 项 | 规则 |
|---|---|
| 所有阶段 | 先图后文。一句一事实。对比用表。少字 |
| P5 | 设计完成后，系统架构师列争议点与逻辑歧义点。用演绎法推理。「结论」段写 `待裁决：N`。N=0 时无需确认，P5 无证据；N>0 时御零使逐项确认，登记成员运行 `attest p5 --by <成员>` 写证据 |
| P5 禁止 | AI 不写「通过 / 需改 / 驳回」。有待裁决项时人未确认不进 P6 |
