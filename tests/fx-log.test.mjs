import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
const skillRoot = join(repo, "skills/fx-log");
const read = name => readFileSync(join(skillRoot, name), "utf8");

test("Logging skill has discoverable metadata and valid local references", () => {
  const source = read("SKILL.md");
  assert.match(source, /^---\nname: fx-log\ndescription: .+\n---\n/);
  assert.match(source, /日志规范/);
  assert.match(source, /不用于业务埋点/);
  assert.ok(source.split("\n").length < 500);
  for (const match of source.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1].split("#")[0];
    if (/^(https?:|#)/.test(target)) continue;
    assert.equal(existsSync(join(skillRoot, target)), true, `missing reference: ${target}`);
  }
});

test("Logging skill defines structured fields, levels and correlation", () => {
  const source = [read("SKILL.md"), read("reference.md")].join("\n");
  for (const term of [
    "结构化 JSON", "一行一条", "timestamp", "severity", "event", "message",
    "service.name", "service.version", "deployment.environment", "trace_id",
    "span_id", "request_id", "attributes", "TRACE", "DEBUG", "INFO", "WARN",
    "ERROR", "FATAL", "小写点分层"
  ]) assert.ok(source.includes(term), `missing log field or level: ${term}`);
  assert.match(source, /ISO 8601 UTC/);
  assert.match(source, /W3C Trace Context/);
});

test("Logging skill covers security, audit, frontend and task logs", () => {
  const source = [read("SKILL.md"), read("reference.md")].join("\n");
  for (const term of [
    "审计日志", "只追加", "脱敏", "密码", "令牌", "Cookie", "个人数据",
    "保留", "删除", "前端", "console.log", "任务日志", "采样", "限流"
  ]) assert.ok(source.includes(term), `missing log rule: ${term}`);
  assert.match(source, /OpenTelemetry Logs Data Model/);
  assert.match(source, /OWASP Logging Cheat Sheet/);
  assert.match(source, /请求体和响应体默认关闭|请求体和响应体默认不记录/);
});

test("Logging examples include valid records, anti-patterns and review questions", () => {
  const source = read("examples.md");
  for (const term of [
    "正例", "反例", "order.created", "payment.failed", "user.role.changed",
    "job.batch.completed", "ui.request.failed", "生产环境裸 console", "评审问题"
  ]) assert.ok(source.includes(term), `missing example: ${term}`);
  assert.match(source, /"timestamp":"2026-12-12T08:30:00\.123Z"/);
  assert.match(source, /"severity":"ERROR"/);
  assert.match(source, /"result":"success"/);
});
