# F-005 安装器建立商务文档目录技术设计

## 影响范围

| 模块 | 改动 |
|---|---|
| `harness/src/install.mts` | 源码：`projectFiles()` 增加 docs 模板文件与 `.gitkeep`；`uninstallCandidates()` 覆盖新文件 |
| `harness/dist/install.mjs` | 构建产物：与源码同步；本仓库实际运行的是该文件 |
| `templates/docs-readme.md` | 新增：`docs/README.md` 的安装包模板 |
| `harness/task.example.json` | 修正 `docs/example/*` 为 `.fxcode/features/F-001-example/*` |
| `.fxcode/task.example.json` | 同上，与安装包副本一致 |
| `tests/harness.test.mjs` | 新增四条红测试，用例 ID 为 `F-005-AC-001` 至 `004` |
| `README.md`、`spec/SPEC-STANDARD.md` | 同步目录规范与安装行为说明 |
| 本仓库 `docs/README.md` | 新增，与安装包模板内容一致 |

不改 F-003 上报链路、F-004 任务中心代码、现有 `.fxcode/` 文件结构、`.claude/settings.json` Hook。

### 组件图（UML）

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
    class FileSystem {
      +inspectFile(name): Verdict
      +installFiles(items): Report
      +removeUnchanged(items): Report
    }
    class DocsTemplate {
      +README: string
      +GITKEEP: Buffer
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

`DocsTemplate` 是本功能唯一新增内容源。其余组件沿用安装器现有边界，不新建模块。

## 接口与数据

安装器 CLI 契约不变，仍为 `install.sh [项目目录] [--agent ...] [--check] [--uninstall]`。新增文件项如下：

| 文件名 | 内容来源 | 说明 |
|---|---|---|
| `docs/README.md` | `templates/docs-readme.md` | 目录用途 + 接入提示 |
| `docs/bidding/.gitkeep` | 空 Buffer | 商务目录占位 |
| `docs/proposal/.gitkeep` | 空 Buffer | 商务目录占位 |
| `docs/solution/.gitkeep` | 空 Buffer | 商务目录占位 |
| `docs/communication/.gitkeep` | 空 Buffer | 商务目录占位 |
| `docs/research/.gitkeep` | 空 Buffer | 商务目录占位 |

`docs/README.md` 模板结构：

```markdown
# docs 商务文档目录
## 目录用途
（五个子目录的用途表）
## 接入提示
（安装与卸载行为、工程产物应放的 .fxcode 路径）
```

## 处理逻辑

### 安装时序图（UML）

```mermaid
sequenceDiagram
    participant Member as 成员
    participant CLI as 安装器 CLI
    participant PF as projectFiles()
    participant FS as 文件系统
    participant R as 安装报告

    Member->>CLI: install(project, --agent)
    CLI->>PF: 生成待写文件清单
    PF-->>CLI: 含六个 docs 文件项
    loop 每个文件项
        CLI->>FS: inspectFile(path)
        FS-->>CLI: planned / reused / skipped / conflict
    end
    alt 无冲突
        CLI->>FS: installFiles(planned)
        FS-->>CLI: 写入完成
        CLI->>R: 记录 files.created 与 files.reused
    else 有冲突
        CLI->>R: 记录 conflicts，不写入
    end
    CLI-->>Member: 输出报告与退出码
```

### 卸载时序图（UML）

```mermaid
sequenceDiagram
    participant Maintainer as 维护人
    participant CLI as 安装器 CLI
    participant UC as uninstallCandidates()
    participant FS as 文件系统
    participant R as 卸载报告

    Maintainer->>CLI: uninstall(project)
    CLI->>UC: 生成可卸载文件清单
    UC-->>CLI: 含六个 docs 文件项
    loop 每个文件项
        CLI->>FS: 读取当前内容
        alt 文件不存在
            CLI->>R: 跳过，不记入报告
        else 内容与安装包一致
            CLI->>FS: 删除文件
            FS-->>CLI: deleted
        else 文件已改动
            CLI->>R: skipped，原因 changed
        end
    end
    CLI-->>Maintainer: 输出报告与退出码
```

1. `projectFiles()` 在文件清单末尾追加六项：一个说明文件与五个 `.gitkeep`。
2. 模板读取复用 `projectDoc()` 机制；`.gitkeep` 内容为空 Buffer。
3. 预检 `--check` 只报告 `planned` 与 `conflicts`，不写文件；`conflicts` 为空时退出码 0，非空时退出码 1。沿用安装器现有行为，规格输入输出段不再另列检查报告。
4. 安装 `--agent` 无冲突时写入；已有文件按 `inspectFile()` 现有规则判定 reused 或 conflict。
5. 卸载 `--uninstall` 时，`uninstallCandidates()` 包含六项；只删除内容一致者，用户改动保留。
6. `task.example.json` 两处副本统一替换 P1–P9 路径。

幂等：重复安装内容一致时报告 reused，不写入、不报错。重复卸载无匹配文件时，终端输出「未删除任何文件」，报告的三个数组为空。文件不存在时不记入 `skipped`，原因值只有 `changed`。

## 事务与并发

无数据库事务。安装器使用逐文件 `wx` 标志写入；失败时按现有 `installFiles()` 回滚逻辑删除本次创建的文件与空目录。并发安装同一目标目录不在本功能范围内，由成员避免；发现冲突时按现有报告机制停止。

## 权限与异常

| 异常 | 返回 | 日志 / 报告 |
|---|---|---|
| 已有同名文件且内容不同 | 退出码 1，`conflicts` 含路径 | 报告 `hints` 提示已有内容冲突 |
| 目录路径被文件占用 | 退出码 1，`conflicts` 含父路径 | `inspectFile()` 返回 conflict |
| 目标目录不可写 | 退出码 1 | 捕获异常，输出「安装失败：…」 |
| 卸载时文件被改动 | 退出码 0 | `files.skipped` 原因 `changed` |
| Node.js 低于 22 | 退出码 1 | 输出要求升级 Node.js |

## 验证方法

| AC | 测试入口 | 可观察断言 |
|---|---|---|
| AC-001 | `tests/harness.test.mjs` 用例 `F-005-AC-001` | 临时目录安装后六个文件存在；`files.created` 含六个路径 |
| AC-002 | 同上，用例 `F-005-AC-002` | 说明文件含「目录用途」「接入提示」两段与三个关键路径 |
| AC-003 | 同上，用例 `F-005-AC-003` | 篡改后卸载，文件存在；`files.skipped` 含路径与 `changed` |
| AC-004 | 同上，用例 `F-005-AC-004` | 两份 example 的 P1–P9 路径无 `docs/example` 且含 `.fxcode/features/F-001-example/` |

测试命令：`node --test --test-reporter=./.fxcode/test-reporter.mjs tests/harness.test.mjs`。无界面，提供文本示意图见 P5 `review-design.md`；本功能无界面行为，HTML 原型不适用。
