# 23.fxspec（23_agents）开发指南

本仓库是 fxcode 规格驱动开发框架的源码仓库，**不在本仓自举安装 `.fxcode/`**。规则、工具与技能只维护源文件，避免源与接入副本混淆。

## 目录结构

| 位置 | 职责 |
|---|---|
| `spec/` | 规范源文件（`SPEC-STANDARD.md` 为唯一规则源）、行为规则、数据库与需求接入规范 |
| `templates/` | 分发到目标项目的模板（intake、test-config、scenario-report 等） |
| `harness/src/` | 安装器、阶段门禁、Hook 协议、任务中心上报等 TypeScript 源码 |
| `harness/dist/` | `harness/` 的构建产物（由 `npm run build` 生成，勿手改） |
| `orchestrator/` | 多 Agent 终端编排（rex / tmux 窗格与派工） |
| `center-server/` | 任务中心服务端（Node 原生 http + node:sqlite） |
| `center-web/` | 任务中心前端（Vite + React） |
| `skills/` | 随框架分发的技能包源文件（fx-spec、fx-team、fx-dispatch、fx-ui、fx-log、fx-e2e-test 等） |
| `tests/` | 根级单元与集成测试（在临时目录模拟目标项目安装与校验） |
| `docs/01-product/`、`docs/03-features/` | 产品术语、待办与各功能（F-001 起）的规格、设计与验收记录 |

## 常用命令

要求 Node.js 22+。

```bash
npm run typecheck   # TypeScript 类型检查
npm run build       # 编译 harness/src → harness/dist
npm test            # 运行 tests/*.test.mjs
```

修改 `center-web/` 时，进入 `center-web/` 单独执行构建与检查。

## 开发约定

- 改规则先改 `spec/` 与 `templates/`，改工具先改 `harness/src/`，不要直接改 `harness/dist/`。
- 目标项目里的 `.fxcode/`、宿主 Hook 与技能软链均由 `install.mjs` 生成；验证安装或门禁行为时在临时目录中运行，不在本仓根目录安装。
- 设计或行为发生变化时，同步更新 `docs/03-features/<功能号>/` 下对应的规格与设计文档。
