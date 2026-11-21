# Java 测试接入

用项目已有的 Maven 或 Gradle 入口。优先使用项目内的 wrapper。按验收条件注明测试类和方法。记录影响测试行为的构建配置。

项目测试适配器把实际结果写入 `HARNESS_REPORT` 指定的路径。JUnit 报告中的断言失败、执行错误和跳过必须有独立状态。适配器保留测试进程的退出码。配置方法见 `.fxcode/CONTRACT.md` 第 15 章。
