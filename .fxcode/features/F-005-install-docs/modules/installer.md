# 安装器模块级设计（F-005）

## 结论（金字塔顶层）

安装器模块是唯一改动边界。它把安装包中的商务文档模板写入目标项目，并保证卸载时不删除用户改动。新增文件不进入 `.fxcode/`，不建立新模块、不引入运行时依赖、不改变 F-003 上报契约。

本节对应 `.fxcode/CONTRACT.md` 1.5「模块设计」，是用户定义的「SPEC 扩展型设计」产物。

## 1. 为什么改（Why）

| 证据 | 结论 |
|---|---|
| 用户口述「我安装了 怎么没有按照约定 建立 docs 目录呢」 | 已安装项目没有 `docs/`，现状与用户预期不一致 |
| `harness/dist/install.mjs` 的 `projectFiles()` 只列出 `.fxcode/` 文件 | 安装器当前不建立 `docs/`，不是偶发故障 |
| README 第 26–35 行规定 `docs/` 只放商务文档，不放工程产物 | 新目录必须有明确用途边界，不能把 `.fxcode/` 内容复制过去 |
| `.fxcode/task.example.json` 与 `harness/task.example.json` 使用 `docs/example/*` | 示例路径与目录约定冲突，必须同批修正 |

## 2. 改什么（What）

| 对象 | 改动 | 不改 |
|---|---|---|
| `projectFiles()` | 追加 `docs/README.md` 与五个 `.gitkeep` | 现有 `.fxcode/` 文件清单 |
| `uninstallCandidates()` | 覆盖同一批新增文件 | 用户数据、已有项目原有文件 |
| `templates/docs-readme.md` | 新增说明文件模板 | `.fxcode/` 产物模板 |
| `task.example.json` 两份 | P1–P9 路径改为 `.fxcode/features/F-001-example/*` | P10 路径 |
| 安装包文档 | README、`spec/SPEC-STANDARD.md` 同步安装行为 | 其他功能规格 |

## 3. 谁负责（Who）

| 角色 | 会话标识 | 职责 |
|---|---|---|
| system-architect | sa-003 | 维护本模块设计；负责 UML 表达和模块边界 |
| backend-dev | impl-003 | 只改安装器源码与构建产物，写红测试前不实现 |
| unit-tester | ut-003 | 先写四条红测试，再配合绿证据 |
| code-reviewer | cr-003 | 独立复核实现，不参与实现 |
| e2e-dev | ed-003 | 编写 e2e 文档、DSL、脚本 |
| e2e-tester | et-003 | 执行 e2e、记录报告与日志 |
| team-lead | 当前窗格 | 派工、看板、证据核对，不写业务代码 |

## 4. 何时做（When）

| 阶段 | 进入条件 | 出口条件 |
|---|---|---|
| P4 | P3 pass | 六段设计、模块设计、任务清单齐备；UML 图覆盖组件与时序 |
| P5 | P4 pass | 独立评审报告五段齐全；项目负责人逐项确认 |
| P6 | P5 人确认完成 | 四条 AC 各有有效红证据与绿证据 |
| P8 | P7 pass | e2e 场景覆盖每条 AC；报告、截图、日志、汇总齐备 |

## 5. 在哪里改（Where）

| 路径 | 作用 |
|---|---|
| `harness/src/install.mts` | 安装器源码 |
| `harness/dist/install.mjs` | 实际运行的安装器产物 |
| `templates/docs-readme.md` | `docs/README.md` 内容源 |
| `harness/task.example.json` | 安装包内的任务配置示例 |
| `.fxcode/task.example.json` | 接入项目的任务配置示例副本 |
| `tests/harness.test.mjs` | 四条 AC 的测试入口 |
| `docs/README.md`（本仓库） | 自建样本，验证模板内容一致 |

## 6. 怎么做（How）

1. `projectFiles()` 在清单末尾追加六个文件项，空 Buffer 表示 `.gitkeep`。
2. `check` 模式只判定 `planned`，不写文件。
3. `install` 模式沿用 `inspectFile()` 冲突规则，复用 `installFiles()` 写入和回滚。
4. `uninstall` 模式沿用 `uninstallCandidates()`；内容变化的文件进入 `skipped` 并记 `changed`。
5. 两份 `task.example.json` 用相同字符串替换 P1–P9 路径。
6. 文档同步安装行为，不写超出规格的承诺。

## 7. 成本与边界（How much）

| 项 | 取值 |
|---|---|
| 新增文件 | 安装包 1 个模板；目标项目 6 个文件；本仓库 1 个样本 |
| 运行时依赖 | 0 |
| 数据库变更 | 0 |
| 配置契约变更 | 只改示例文件路径，不改 gate 读取规则 |
| 兼容范围 | 不追溯已安装项目 |

## 8. UML 组件图

```mermaid
classDiagram
    class InstallerCLI {
      +install(project, agent)
      +check(project)
      +uninstall(project)
    }
    class ProjectFiles {
      +projectFiles(project, version): FileItem[]
      +uninstallCandidates(project, version): FileItem[]
    }
    class FileItem {
      +name: string
      +content: string|Buffer
      +executable?: boolean
    }
    class DocsTemplate {
      +README: string
      +GITKEEP: Buffer
    }
    class FileSystem {
      +inspectFile(name): Verdict
      +installFiles(items): Report
      +removeUnchanged(items): Report
    }
    class Report {
      +files.created: string[]
      +files.reused: string[]
      +files.deleted: string[]
      +files.skipped: string[]
      +conflicts: string[]
    }
    InstallerCLI --> ProjectFiles : 调用
    ProjectFiles --> FileItem : 生成
    ProjectFiles --> DocsTemplate : 读取
    InstallerCLI --> FileSystem : 调用
    FileSystem --> Report : 输出
```

## 9. UML 时序图

```mermaid
sequenceDiagram
    participant Member as 成员
    participant CLI as 安装器 CLI
    participant PF as projectFiles()
    participant FS as 文件系统
    participant R as 报告

    Member->>CLI: install(project, --agent)
    CLI->>PF: 生成文件清单
    PF-->>CLI: 六个 docs 文件项
    loop 每个文件项
        CLI->>FS: inspectFile(path)
        FS-->>CLI: planned / reused / skipped / conflict
    end
    alt 无冲突
        CLI->>FS: installFiles(planned)
        FS-->>CLI: 写入完成
        CLI->>R: files.created / files.reused
    else 有冲突
        CLI->>R: conflicts，不写入
    end
    CLI-->>Member: 报告与退出码
```

## 10. 模块不变量

| 编号 | 不变量 | 违反后处置 |
|---|---|---|
| INV-001 | `docs/README.md` 只来自 `templates/docs-readme.md` | 测试断言两段与关键路径，失败即红 |
| INV-002 | 五个商务子目录只放 `.gitkeep` | 安装报告必须列出五个相对路径 |
| INV-003 | 用户改动的文件不被卸载删除 | 卸载报告 `skipped` 原因必须是 `changed` |
| INV-004 | P1–P9 示例路径不含 `docs/example` | 两份 example 内容断言 |
| INV-005 | `harness/src/install.mts` 与 `harness/dist/install.mjs` 行为一致 | 两条 AC 的 source 都登记两个文件 |
