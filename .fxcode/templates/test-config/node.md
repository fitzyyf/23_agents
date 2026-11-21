# JavaScript 与 TypeScript 测试接入

使用项目现有的测试框架和启动命令。使用 Node.js 内置测试框架时，可以引用随包安装的报告器。

```sh
node --test --test-reporter=./.fxcode/test-reporter.mjs test_example.mjs
```

用例名称在同次运行中必须唯一，并与任务配置中的 `case` 匹配。其他框架需要把实际用例结果写到 `HARNESS_REPORT` 指定的路径。配置方法见 `.fxcode/CONTRACT.md` 第 15 章。
