# F-005 安装器建立商务文档目录功能规格

## 目标

安装器在目标项目建立商务文档目录 `docs/`，写入说明文件，并支持卸载时安全删除。来源：F-005 need.md。

## 范围 / 非目标

范围见 need.md「范围」段。非目标见 need.md「非目标」段。本功能不追溯修改已安装项目。

## 行为规则

| 编号 | 规则 |
|---|---|
| R-001 | 安装时若目标项目无 `docs/`，建立 `docs/README.md` 与五个商务子目录的 `.gitkeep` |
| R-002 | 五个商务子目录为 `bidding/`、`proposal/`、`solution/`、`communication/`、`research/` |
| R-003 | `docs/README.md` 内容含目录用途与接入提示两部分；接入提示写明安装与卸载行为、工程产物应放的 `.fxcode/` 路径 |
| R-004 | 安装报告的 `files.created` 列出新建的 `docs/README.md` 与五个 `.gitkeep` |
| R-005 | 目标文件已存在时不覆盖，按现有冲突规则在报告中给出提示 |
| R-006 | 卸载时只删除内容与安装包一致的文件；用户改动与用户数据保留；已有项目原有文件保留 |
| R-007 | `task.example.json` 的 P1 至 P9 产物路径为 `.fxcode/features/F-001-example/*`，不含 `docs/example/*` |
| R-008 | 本仓库自身 `docs/` 补入 `docs/README.md` |

## 输入输出

| 项 | 类型 | 约束 |
|---|---|---|
| 目标项目目录 | 路径 | 必须已有且可写；安装器只写该目录 |
| 安装报告 | JSON | 含 `files.created`、`hints`、`conflicts` |
| `docs/README.md` | 文本文件 | UTF-8；内容来自安装包模板 |
| `.gitkeep` | 空文件 | 五个商务子目录各一个 |
| 卸载报告 | JSON | 含 `files.deleted`、`files.skipped`、`files.retained` |

## 异常边界

| 异常 | 处置 |
|---|---|
| `docs/README.md` 已存在且内容不同 | 不覆盖；报告 `conflicts` 含该路径，安装停止写入 |
| `docs/README.md` 已存在且内容一致 | 复用；报告 `files.reused` 含该路径 |
| 商务子目录已存在但为文件 | 视为路径冲突，停止写入并报告 |
| 卸载时文件被用户改动 | 保留；报告 `skipped` 原因 `changed` |
| 目标目录不可写 | 安装失败，报告原文错误 |

## 验收标准

```gherkin
功能: 安装器建立商务文档目录（F-005-install-docs）

  场景: 空项目安装后生成商务文档目录（AC-001）
    假如 目标项目没有 docs 目录
    当 Coding Agent 在该项目运行安装器
    那么 docs/README.md 存在
    并且 docs/bidding/.gitkeep、docs/proposal/.gitkeep、docs/solution/.gitkeep、docs/communication/.gitkeep、docs/research/.gitkeep 存在
    并且 安装报告 files.created 列出这六个文件

  场景: 文档说明含用途与接入提示（AC-002）
    假如 安装器已写入 docs/README.md
    当 成员打开该文件
    那么 文件内容有「目录用途」段
    并且 文件内容有「接入提示」段
    并且 「接入提示」写明工程产物放在 .fxcode/features/ 与 .fxcode/product/
    并且 「接入提示」写明卸载只删除内容未变的文件

  场景: 卸载保留用户改动（AC-003）
    假如 安装器写入的 docs/README.md 已被成员写入新段落
    当 维护人运行卸载器
    那么 该 docs/README.md 仍存在
    并且 卸载报告 files.skipped 含 docs/README.md 且原因为 changed

  场景: 任务配置示例指向工程目录（AC-004）
    假如 成员打开 .fxcode/task.example.json
    当 查看 artifacts 的 p1 至 p9 路径
    那么 路径以 .fxcode/features/F-001-example/ 开头
    并且 路径不含 docs/example/
```

## 验证方式

| AC | 验证方式 | 命令 |
|---|---|---|
| AC-001 | Node.js 原生测试：临时目录安装，断言六个文件存在且报告列出 | `node --test tests/harness.test.mjs`，用例 `F-005-AC-001` |
| AC-002 | Node.js 原生测试：读取 `docs/README.md`，断言两段与接入提示关键路径 | 同上，用例 `F-005-AC-002` |
| AC-003 | Node.js 原生测试：篡改说明文件后卸载，断言文件保留且报告给出 changed | 同上，用例 `F-005-AC-003` |
| AC-004 | Node.js 原生测试：读取两份 example，断言无 `docs/example` 且含新前缀 | 同上，用例 `F-005-AC-004` |

## 界面约束

本功能无界面。安装器为命令行工具，`docs/README.md` 为纯文本说明文件，不涉及第 17 章界面四态。

## 埋点清单

| AC | 是否需要埋点 | 事件名 |
|---|---|---|
| AC-001 | 否 | — |
| AC-002 | 否 | — |
| AC-003 | 否 | — |
| AC-004 | 否 | — |
