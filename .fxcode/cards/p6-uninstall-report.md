# P6 交付报告：安装器卸载能力（T-010 / D-004-06）

## 改动文件（卡内授权范围）

| 文件 | 改动 |
|---|---|
| harness/src/install.mts | 新增 `--uninstall`：解析 `uninstall` 布尔选项；`uninstallCandidates()` 收集候选（specFiles + 三语言 profile + 全宿主注册文件 + git hook，按归一化路径去重，不依赖 --agent）；`uninstallProject()` 逐文件字节比对（`Buffer.equals`），一致才删，并输出 JSON 报告 |
| harness/dist/install.mjs | `npm run build` 重新生成，与 src 行为一致 |
| tests/harness.test.mjs | 新增用例「F-004 T-010. Uninstall removes only unchanged installer files and keeps user data」 |
| install.sh | 零改动：`exec node harness/dist/install.mjs "$@"` 已全量转发新参数 |
| install.ps1 | 新增 `[switch]$Uninstall`，拼接 `--uninstall` 传给安装器 |
| README.md | 7.1 速查表加「卸载预检 / 卸载」两行；新增 7.6 卸载小节（命令、三类清单说明、保留范围） |

## 实现口径

- 卸载候选集 = projectFiles + node/java/python 三个 profile（抗语言检测漂移）+ 全部宿主 hostFiles + git hook 路径，去重后逐个比对。
- 只删「当前字节内容与安装包将写内容一致」的文件。方向保守：宁留勿删。
- 跳过原因：`.fxcode/` 命名空间内容不同 → `changed`；项目命名空间（entry 文件、宿主配置、git hook）内容不同 → `project-original`；保护路径 `.fxcode/task.json`、`.fxcode/center.json`、`.fxcode/evidence/` → `user-data`（不参与删除，即使内容一致）。
- 删除后按路径长度降序 `rmdirSync` 清理空目录；非空目录与项目根目录保留。
- `--uninstall --check` 返回与实删完全相同的 files 结构，不删除任何文件。
- `--uninstall` 拒绝 `--center` / `--center-project`。
- 报告字段：`mode`（uninstall / uninstall-check）、`version`、`files.deleted / skipped / retained`、`hints`。
- 未安装过的目录：提示「未检测到 .fxcode 安装目录」，不报错。

## TDD 记录

红（实现前，2026-11-21）：

```
node --test tests/harness.test.mjs
not ok 13 - F-004 T-010. Uninstall removes only unchanged installer files and keeps user data
error: 安装失败：安装参数无效。用 --help 查看用法。
1 !== 0 (ERR_ASSERTION, execute 断言退出码)
# tests 19 | # pass 18 | # fail 1
```

绿（实现后）：

```
node --test tests/harness.test.mjs
ok 13 - F-004 T-010. Uninstall removes only unchanged installer files and keeps user data
# tests 19 | # pass 19 | # fail 0
```

## 全量验证

```
npm run build
# tsc -p tsconfig.json，无错误，dist 重新生成

npm test
# tests 26 | pass 19 | fail 7
```

`npm test` 的 7 个失败全部来自 `tests/center-server.test.mjs`（AC-001…AC-008），原因：`缺少 center-server/dist/index.mjs（先构建 center-server）`。该文件与 center-server 均为本卡禁止触碰的卡外文件（另一成员在建、未构建）。与安装器卸载能力无关。

## 未解决项

- `npm test` 全量绿需等 center-server 构建产物（卡外，未处理）。
- 会话中多次工具调用负载损坏：install.mts 一处损坏已当场修复并经 `tsc` 严格编译 + 全部用例验证；install.ps1/README 每次编辑后已 grep 核对。最终状态以本报告 verify 行的命令结果为准。

done: 安装器支持 --uninstall 与 --uninstall --check，只删本安装器创建且字节未变的文件，报告输出 deleted/skipped/retained 三类清单，保留用户数据、已有改动与项目原有文件；install.sh 零改动全量转发，install.ps1 加 -Uninstall，README 补 7.1 与 7.6；TDD 红绿留证（红：19 用例 1 败于「安装参数无效」；绿：19/19）|verify: npm run build 通过；node --test tests/harness.test.mjs 19/19 绿；npm test 26 用例 19 绿 7 败（均为卡外 center-server 缺构建产物）|pending: npm test 全量绿待 center-server 构建后复跑
