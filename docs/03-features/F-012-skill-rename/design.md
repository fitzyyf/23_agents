# F-012 技能命名统一设计

## 结构

```mermaid
flowchart LR
    S[技能源目录] --> C[名称与元数据]
    C --> U[用户级安装器]
    C --> P[项目安装器]
    U --> UM[旧名目录删除]
    P --> PM[旧项目正文与入口删除]
    UM --> R[报告删除、复用、保留]
    PM --> R
```

名称映射同时服务源目录、安装器和文档。安装器不判断旧名副本的来源，一律删除后再装新名。

## 命名

| 类别 | 名称 |
|---|---|
| 默认共用技能 | `fx-spec`、`frontend-design`、`sap-fiori-guidelines`、`ui-craft-dense-dashboard`、`fx-ui`、`web-design-guidelines`、`fx-log` |
| 按需共用技能 | `fx-deconstruct`、`fx-user-manual`、`fx-e2e-test`、pstack 子技能 |
| 项目技能 | `fx-team`、`fx-dispatch`、`fx-write-style` |

默认技能仍为七项。外部参考技能不进入 `fx-` 命名检查。

## 用户级删除

安装器维护新旧名称映射。处理新名时，若旧目录存在：

1. 删除旧目录和同名锁目录。
2. 不读取归属记录，不比对内容，不保留本地修改。
3. 删除路径写入报告的 `removed`。
4. 预览模式只报告，不删除。
5. 删除后继续现有安装或升级流程，新名按受管规则写入。

未指定技能时，安装器同时删除没有用户级替代的旧名：`fxcode-team`、`fxcode-dispatch`、`doc-style`。
旧名不能作为 `--skill` 参数。安装器提示对应新名。

## 项目级删除

项目技能正文位于 `.fxcode/skills/<旧名>/`，宿主入口固定在八个宿主目录。安装、升级和卸载时：

1. 删除旧名正文目录，包括其中的额外文件。
2. 删除每个已知宿主目录中同名入口，软连接和实体副本都删。
3. 路径上级不是实体目录时跳过并写入 `skipped`。
4. 新名正文和入口由现有安装和升级流程写入。

旧名清单固定在源码中：`ui-design-system`、`frontend-design`、`sap-fiori-guidelines`、`ui-craft-dense-dashboard`、`web-design-guidelines`、`doc-style`、`fxcode-team`、`fxcode-dispatch`。不再保留旧发布基线摘要。

## 端到端测试技能

`fx-e2e-test` 从本机公共技能迁入发布包，保留 `references/schema.md` 和三个 Python 脚本。脚本只依赖 Python 3 标准库。技能名、标题和示例路径改为 `fx-e2e-test`，不保留 `e2e-qa` 目录。

## 关键决策

| 决策 | 理由 |
|---|---|
| 使用 `fx-` 前缀 | 一眼识别自研技能，避免与外部技能混淆 |
| 外部技能不改名 | 改名会破坏来源、许可和上游同步 |
| 删除而非迁移 | 判断归属和内容会留下静默残留的旧名技能，删除后重装可保证只有一套 |
| 旧名清单一律处理 | 不读取旧记录，代码和测试更少 |
| 项目删除不要求摘要一致 | 旧正文由安装器生成，项目自定义内容放在 `cards/` 和 `features/` |
| 中心项目 ID 不改 | 已落库数据和接口标识不能随展示名变化 |
| `fx-e2e-test` 按需安装 | 技能含脚本和特定流程，不适合所有项目默认加载 |

## 验证

```sh
npm run typecheck
npm run build
node --test tests/shared-skills.test.mjs tests/project-skills.test.mjs tests/harness.test.mjs tests/fx-ui.test.mjs tests/fx-e2e-test.test.mjs
npm test
```
