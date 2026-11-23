# Python 测试接入

用项目当前的 Python 环境和测试框架。例如 pytest 项目可以按用例节点选择测试。把夹具和会改变断言的配置登记为测试输入。

项目测试适配器把实际用例结果写入 `HARNESS_REPORT` 指定的路径。收集阶段错误、未执行和跳过必须保留各自含义。适配器保留测试进程的退出码。配置方法见 `.fxcode/CONTRACT.md` 第 13.4 节。

运行 `node .fxcode/gate.mjs unit` 可独立执行全部验收用例并写单元证据。声明完成前必须通过；完成类 Hook 用 `unit --check` 校验证据。
