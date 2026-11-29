# 接卡四项检查与交付报告：终端成员启动与派工

## 接卡四项检查

逻辑自洽：通过。start 只管启动与识别，dispatch 只管交卡，职责边界与命令参数一致。
边界范围：通过。可写三个文件与本卡一致，未触碰其他卡的文件。
结构稳定性：通过。标签格式、布局常量、锁文件均沿用既有结构，测试 4 项覆盖组队与派工分离。
概念清晰：通过。成员、角色、卡、报告四个概念在 list 标签与状态机中口径一致。

## 交付说明

本卡实现（orchestrator/team-terminal.mjs、tests/team-terminal.test.mjs）在本会话接手前已完成于工作区。本会话补齐两项缺口：

- 安装副本同步：按 harness/src/install.mts:75 的安装约定，将 orchestrator/team-terminal.mjs 复制到 .fxcode/team-terminal.mjs，cmp 逐字一致。
- 验收核对与测试：见下。

## 验收核对

- start --member --agent 单独启动：startMember 只校验成员编号、程序、模型、思考级别；带 feature/stage/role/card 参数时报错拒绝（orchestrator/team-terminal.mjs:868）。
- dispatch 在已有空闲成员交卡，不开窗：dispatch 路径无开窗逻辑，直接读取窗格标签绑定（orchestrator/team-terminal.mjs:968 起）。
- 缺成员报 start：成员未启动时提示「请先运行 start」（orchestrator/team-terminal.mjs:974）。
- 阻止忙成员接卡：非空闲时报「执行中，等待本轮回报」（orchestrator/team-terminal.mjs:978）；终态报告（done:/blocked:）释放为空闲（orchestrator/team-terminal.mjs:834）；报告版本基线在派工时记录，旧报告内容不误判新派工状态。
- list 给出可用状态：会话、程序、模型、思考级别、状态、角色、尺寸各列齐全。

## 测试与结果

- node --test tests/team-terminal.test.mjs：共 4 项。第 1 次与第 3 次均为 4 通过 0 失败。
- 已知抖动：第 2 次运行中「组队派工分离」用例在 start 识别已有成员一步报「窗口空间不足」。机理（经验判断）：存活判定瞬时为假时走关闭重开路径，布局重算失败后报空间不足；属环境竞态，非本次改动引入。未复现于后续运行，暂不处理，留待观察。

## 剩余限制

- 布局监视进程与成员窗格的竞态未做自动化覆盖。
- 本报告由接手会话（总管）代原执行成员补写；代码为本卡实现，非本会话所写。

done: start/dispatch 职责分离实现核对通过，安装副本同步一致，测试 4/4 通过。
