# JavaScript 与 TypeScript 测试接入

使用项目现有的测试框架和启动命令。使用 Node.js 内置测试框架时，可以引用随包安装的报告器。

```sh
node --test --test-reporter=./.fxcode/test-reporter.mjs test_example.mjs
```

用例名称在同次运行中必须唯一，并与任务配置中的 `case` 匹配。其他框架需要把实际用例结果写到 `HARNESS_REPORT` 指定的路径。配置方法见 `.fxcode/CONTRACT.md` 第 13.4 节。

运行 `node .fxcode/gate.mjs unit` 可独立执行全部验收用例并写单元证据。声明完成前必须通过；完成类 Hook 用 `unit --check` 校验证据。

## 写入单场景报告

阶段校验执行测试命令时传入 `HARNESS_SCENARIOS`。项目测试读取其中的场景清单，并向各自的 `report` 路径写 HTML。Node.js 报告器同时向 `HARNESS_REPORT` 写机器结果。

下面的 `test_example.mjs` 可配合示例配置运行。用例从文件读取安装后的报告模板，验证实际交付物。接入项目时，按业务规格替换本例的操作、断言与复现条件。报告有多条用例时，在各用例完成后汇总写一次。

```js
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

test("AC-001", () => {
  const scenario = JSON.parse(process.env.HARNESS_SCENARIOS || "[]")
    .find(item => item.cases.includes("AC-001"));
  const input = ".fxcode/templates/scenario-report.html";
  const start = new Date().toISOString();
  let observed = "尚未读到报告模板";
  let verdict = "失败";
  try {
    const html = readFileSync(input, "utf8");
    const hasBody = html.includes("<body>") && html.includes("</body>");
    observed = hasBody ? "模板含 HTML 正文" : "模板缺少 HTML 正文";
    assert.ok(hasBody, observed);
    verdict = "通过";
  } finally {
    if (scenario) {
      const version = JSON.parse(readFileSync(".fxcode/install.json", "utf8")).version;
      const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      mkdirSync(dirname(scenario.report), { recursive: true });
      writeFileSync(scenario.report, `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<title>读取安装后的报告模板</title><body><h1>读取安装后的报告模板</h1>
<p>场景 ${escape(scenario.id)}　功能测试　结论：${verdict}</p>
<p>安装版本 ${escape(version)}　环境 ${escape(process.platform)} / ${escape(process.version)}</p>
<p>批次及开始时间 ${start}　结束时间 ${new Date().toISOString()}</p>
<p>AC-001：读取安装后的模板。预期：模板含 HTML 正文。实测：${observed}。</p>
<p>复现：在项目根目录运行 node .fxcode/gate.mjs check p7。</p>
<p>原始输入：${input}。测试只读模板，无业务数据需清理。</p></body></html>`);
    }
  }
});
```

执行 `node .fxcode/gate.mjs check p7`。打开示例配置登记的 `.fxcode/features/F-001-example/reports/SC-001.html`。
