# fx-e2e-test 数据契约与 JSON 示例

`scripts/render_report.py` 仅读取本文件定义的标准 JSON 结构。所有轮次结果文件均可选，缺失时报告自动标为「未执行」。

受控结论枚举：`通过`、`未通过`、`带瑕疵`、`缺样本`、`未执行`（同时兼容英文别名 `pass`、`fail`、`warn`、`missing`、`skip`）。

---

## 1. `scenarios.json`（场景清单，必填）

| 字段 | 类型 | 说明 |
|---|---|---|
| `project` | string | 项目名称，用于报告标题与顶栏 |
| `version` | string | 清单版本号 |
| `sla_seconds` | number | 可选，端到端单次执行性能参考红线（秒），默认 `300`；超阈值只记入「判定原因」，不影响功能结论 |
| `scenarios` | array | 场景列表 |
| `scenarios[].id` | string | 唯一稳定编号（如 `TS-01`），报告文件名为 `<id-lower>.html` |
| `scenarios[].group` | string | 业务分组名称，总览表按分组聚合统计 |
| `scenarios[].name` | string | 场景名称 |
| `scenarios[].status` | string | `active`（本轮纳入）或 `deferred`（暂缓，不混入失败统计） |
| `scenarios[].layers` | array | 适用验证层，如 `["L0", "L1", "L2", "L3"]` |
| `scenarios[].positive_samples` | array | 正向/干净样本编号列表 |
| `scenarios[].negative_samples` | array | 缺陷/边界/专项样本编号列表 |
| `scenarios[].blocking_criteria` | string | 阻断放行口径 |
| `scenarios[].warning_criteria` | string | 警告或待复核口径 |
| `scenarios[].note` | string | 备注或暂缓原因 |

```json
{
  "project": "示例系统",
  "version": "1.0",
  "sla_seconds": 300,
  "scenarios": [
    {
      "id": "TS-01",
      "group": "核心主流程",
      "name": "标准业务单据全链路校验",
      "status": "active",
      "layers": ["L0", "L1", "L2", "L3"],
      "positive_samples": ["POS-001"],
      "negative_samples": ["NEG-001"],
      "blocking_criteria": "0 真实差异、0 异常调用、0 console.error、0 HTTP 5xx",
      "warning_criteria": "允许规则跳过与待复核项，需记录判定原因",
      "note": "已通过业务确认"
    }
  ]
}
```

---

## 2. `l0-results.json`（L0 配置与样本体检，可选）

| 字段 | 类型 | 说明 |
|---|---|---|
| `generated_at` | string | 生成时间 |
| `total_checks` | number | 有效检查项总数 |
| `blocking_count` | number | 阻断项总数 |
| `warning_count` | number | 告警项总数 |
| `rules` | array | L0 硬规则列表（`rule_id`、`name`、`verdict`） |
| `by_scenario` | object | 按场景编号索引的 L0 结果（`verdict`、`sample_status`、`checks_count`、`findings`） |
| `findings[]` | array | 异常明细（`rule_id`、`severity` 为 `blocking` 或 `warning`、`target`、`responsibility`、`message`、`next_action`） |

```json
{
  "generated_at": "2026-04-16 10:00:00",
  "total_checks": 20,
  "blocking_count": 0,
  "warning_count": 1,
  "rules": [
    { "rule_id": "L0-R1", "name": "配置零重复与零悬空", "verdict": "通过" },
    { "rule_id": "L0-R2", "name": "场景样本齐套性校验", "verdict": "带瑕疵" }
  ],
  "by_scenario": {
    "TS-01": {
      "verdict": "通过",
      "sample_status": "齐套",
      "checks_count": 12,
      "findings": []
    }
  }
}
```

---

## 3. `l1-results.json`（L1 单引擎独立单测，可选）

| 字段 | 类型 | 说明 |
|---|---|---|
| `generated_at` | string | 生成时间 |
| `suites` | array | 全局测试套件列表（`name`、`command`、`tests`、`failures`、`skipped`、`duration`、`verdict`、`responsibility`、`evidence`、`next_action`） |
| `by_scenario` | object | 可选，按场景编号覆盖或补充的 L1 套件列表（`verdict`、`suites`） |

```json
{
  "generated_at": "2026-04-16 10:05:00",
  "suites": [
    {
      "name": "规则计算引擎",
      "command": "pytest tests/unit/test_rules.py",
      "tests": 30,
      "failures": 0,
      "skipped": 0,
      "duration": "2.1s",
      "verdict": "通过",
      "responsibility": "规则引擎"
    }
  ],
  "by_scenario": {}
}
```

---

## 4. `l2-results.json`（L2 真实浏览器界面契约，可选）

| 字段 | 类型 | 说明 |
|---|---|---|
| `generated_at` | string | 生成时间 |
| `driver` | string | 浏览器驱动方式：`ego`（ego-browser）或 `chrome`（Chrome/Chromium/Edge 无头模式） |
| `url` | string | 可选，受检页面地址 |
| `console_error` | number | 全局控制台错误数（兼容 `console_errors`） |
| `http_5xx` | number | 全局 HTTP 5xx 错误数 |
| `assertions` | array | 可选，全局通用界面断言列表（`code`、`desc`、`verdict`、`evidence`） |
| `by_scenario` | object | 按场景编号索引的浏览器校验结果 |
| `by_scenario[id].assertions` | array | 场景级界面断言列表（`code`、`desc`、`verdict`、`evidence`） |
| `by_scenario[id].screenshots` | array | 可选，相对轮次目录的截图路径列表（脚本也会自动扫描 `screenshots/<id-lower>-*.png`） |

```json
{
  "generated_at": "2026-04-16 10:10:00",
  "driver": "chrome",
  "url": "http://127.0.0.1:8080/",
  "console_error": 0,
  "http_5xx": 0,
  "assertions": [
    { "code": "L2-A1", "desc": "页面可访问且主体非空", "verdict": "通过", "evidence": "title=首页" },
    { "code": "L2-A2", "desc": "页面无横向溢出（docOverflow == false）", "verdict": "通过", "evidence": "scrollWidth=1440 <= clientWidth=1440" },
    { "code": "L2-A3", "desc": "0 console.error 与 0 HTTP 5xx", "verdict": "通过", "evidence": "console_error=0, http_5xx=0" }
  ],
  "by_scenario": {
    "TS-01": {
      "verdict": "通过",
      "sample_id": "POS-001",
      "run_id": "RUN-001",
      "console_error": 0,
      "http_5xx": 0,
      "assertions": [
        { "code": "A1", "desc": "页面计数与后端接口勾稽一致", "verdict": "通过", "evidence": "total=12 一致" },
        { "code": "A2", "desc": "0 console.error 与 0 HTTP 5xx", "verdict": "通过", "evidence": "console_error=0, http_5xx=0" }
      ]
    }
  }
}
```

---

## 5. `l3-results.json`（L3 端到端业务回归，可选）

| 字段 | 类型 | 说明 |
|---|---|---|
| `generated_at` | string | 生成时间 |
| `sla_seconds` | number | 可选，覆盖 `scenarios.json` 中的性能参考红线 |
| `runs` | array | 端到端执行记录列表 |
| `runs[].scenario_id` | string | 所属场景编号 |
| `runs[].sample_id` | string | 样本编号 |
| `runs[].kind` | string | 样本类型（如 `正向样本`、`缺陷样本`） |
| `runs[].run_id` | string | 运行号 |
| `runs[].status` | string | 流程终态（如 `DONE`、`FAILED`） |
| `runs[].duration_s` | number | 执行耗时（秒） |
| `runs[].total_checks` | number | 预期比对总项数 |
| `runs[].diff_count` | number | 差异项数 |
| `runs[].errors` | number | 异常调用次数 |
| `runs[].diff_items` | array | 差异明细列表（`key`、`dimension`、`expect`、`actual`、`category` 可选、`reason`） |

差异性质 `category` 支持：`真实差异`、`AI一致待复核`、`规则跳过`、`正向修复`。缺省时渲染器按 `expect` 与 `actual` 自动归类并按上述顺序排序。

```json
{
  "generated_at": "2026-04-16 10:20:00",
  "sla_seconds": 300,
  "runs": [
    {
      "scenario_id": "TS-01",
      "sample_id": "POS-001",
      "kind": "正向样本",
      "run_id": "RUN-001",
      "status": "DONE",
      "duration_s": 38.4,
      "total_checks": 12,
      "diff_count": 1,
      "errors": 0,
      "diff_items": [
        {
          "key": "CHK-01",
          "dimension": "金额核对",
          "expect": "不一致",
          "actual": "一致",
          "reason": "修复精度舍入后恢复一致"
        }
      ]
    }
  ]
}
```

---

## 6. `perf-results.json`（独立性能测试结果，可选）

`render_report.py` 始终生成 `<轮次目录>/perf-report.html`；未提供 `perf-results.json` 时展示「未执行」空态页。

| 字段 | 类型 | 说明 |
|---|---|---|
| `generated_at` | string | 生成时间 |
| `sla_seconds` | number | 可选，覆盖 `scenarios.json` 的单次耗时 SLA 阈值（秒） |
| `verdict` | string | 性能总结论（缺省时由 `stages` 自动汇总） |
| `stages` | array | 性能测试阶段总览（`stage`：`baseline` / `load` / `stress` / `soak`、`label`、`vusers`、`samples`、`p50_s`、`p95_s`、`p99_s`、`tps`、`error_rate`、`verdict`；兼容旧字段 `modes` / `mode` / `total_runs` / `success_rate`；缺失阶段自动标「未执行」） |
| `breakdown` | array | 事务/节点耗时拆解（`name`、`avg_s`、`p95_s`、`share_pct` 可选，缺省按 `avg_s` 占比自动计算；超 SLA 或占比 > 50% 自动标红为瓶颈） |
| `runs` | array | 单次压测明细（`run_id`、`scenario_id`、`vusers`、`duration_s`、`status`、`note`；自动计算 SLA 倍数标签） |

```json
{
  "generated_at": "2026-04-16 10:30:00",
  "sla_seconds": 300,
  "verdict": "带瑕疵",
  "stages": [
    {
      "stage": "baseline",
      "label": "Baseline（基准测试）",
      "vusers": 1,
      "samples": 10,
      "p50_s": 12.4,
      "p95_s": 28.1,
      "p99_s": 31.5,
      "tps": 0.08,
      "error_rate": 0.0,
      "verdict": "通过"
    },
    {
      "stage": "load",
      "label": "Load（负载测试）",
      "vusers": 10,
      "samples": 50,
      "p50_s": 42.0,
      "p95_s": 118.5,
      "p99_s": 145.2,
      "tps": 0.24,
      "error_rate": 0.0,
      "verdict": "通过"
    }
  ],
  "breakdown": [
    { "name": "文档解析", "avg_s": 8.2, "p95_s": 15.0 },
    { "name": "关键字段抽取", "avg_s": 68.4, "p95_s": 142.0 },
    { "name": "规则比对", "avg_s": 11.6, "p95_s": 21.3 },
    { "name": "结果落库", "avg_s": 2.8, "p95_s": 5.1 }
  ],
  "runs": [
    {
      "run_id": "PERF-001",
      "scenario_id": "TS-01",
      "vusers": 1,
      "duration_s": 24.5,
      "status": "DONE",
      "note": "基准单并发稳定"
    }
  ]
}
```
