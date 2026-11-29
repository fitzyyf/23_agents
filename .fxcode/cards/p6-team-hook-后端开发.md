# 同步窗格拦截提示和两份操作手册

后端开发交付同步窗格拦截提示和两份操作手册。

## 阶段与 AC
本次独立维护，验收项为组队与派工分离。任务 3；三张卡无上游依赖。当前中心画布功能的阶段证据不用于本次维护。

## 角色
后端开发负责同步窗格拦截提示和两份操作手册。

## 要求与约束
用户已定案。手工搭窗的拦截提示指向 start。操作手册两版只修组队派工相关内容：组队用 start --member 成员-001 --agent …，不需角色卡；派工选已有空闲成员，用 dispatch --feature … --stage … --role … --member 成员-001 --card … 交首卡和后续卡。使用 list，无旧看板。保持其余流程与手工改动。
读取相关文件当前版本，保留已有未提交修改。失败报告实际原因。遵循 .fxcode/CONTRACT.md 第 4.8.2 节。

## 文件范围
可写：harness/src/hook-protocol.mts、harness/dist/hook-protocol.mjs、.fxcode/hook-protocol.mjs、tests/harness.test.mjs、docs/manual/manual.md、docs/manual/manual.html，以及本卡报告。只读：直接调用链和仓库规范。禁止写入其他卡的文件。禁止改变工作区、暂存区和提交历史的 Git 命令。禁止提交或推送。

## 自验命令
npm run build；node --test --test-name-pattern=窗格 tests/harness.test.mjs；静态核对两版手册

## 出口条件
按上述验收条件核对真实入口并运行自验。回报已运行的命令、结果和剩余限制。

## 报告
写 .fxcode/cards/p6-team-hook-后端开发-report.md。首段写接卡四项检查。末行写 done: 或 blocked:。

## 接卡检查
开工前核对逻辑、边界、结构稳定性和概念。任一项不通过时立即回报。
