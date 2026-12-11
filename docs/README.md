# docs 文档目录

## 目录用途

| 目录 | 用途 |
|---|---|
| `01-product/` | 产品术语表（`term.md`）、需求待办（`backlog.md`）与原始口述记录 |
| `03-features/` | 各功能（F-001 起）的需求、规格、模型、设计、接口与验收记录 |
| `manual/` | 本框架的操作手册源稿与导出产物 |
| `examples/` | 测试配置与场景报告接入示例 |
| `test-reports/` | 场景测试 HTML 报告样例 |
| `bidding/` | 商务文件 |
| `proposal/` | 提案文件 |
| `solution/` | 技术方案文件 |
| `design/` | 设计文档 |
| `module-spec/` | 模块功能规格说明书 |
| `communication/` | 客户沟通记录 |
| `research/` | 调研与学习资料 |

## 约定

- 本仓库是 fxcode 框架源码仓，不自举安装 `.fxcode/`；工程规格与产品文档统一维护在 `docs/01-product/` 与 `docs/03-features/`。
- 目标项目安装后，其 `docs/` 仅放商务文档，工程产物由安装器写入目标项目的 `.fxcode/`。
