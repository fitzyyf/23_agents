import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
const skillRoot = join(repo, "skills/fx-e2e-test");
const read = name => readFileSync(join(skillRoot, name), "utf8");

test("End-to-end skill has discoverable metadata and valid local references", () => {
  const source = read("SKILL.md");
  assert.match(source, /^---\nname: fx-e2e-test\ndescription: .+\n---\n/);
  assert.match(source, /端到端/);
  assert.match(source, /L0/);
  assert.ok(source.split("\n").length < 500);
  for (const match of source.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1].split("#")[0];
    if (/^(https?:|#)/.test(target)) continue;
    assert.equal(existsSync(join(skillRoot, target)), true, `missing reference: ${target}`);
  }
});

test("End-to-end skill covers scenarios, layers, evidence and reports", () => {
  const source = [read("SKILL.md"), read("references/schema.md")].join("\n");
  for (const term of [
    "scenarios.json", "qa-config.json", "positive_samples", "negative_samples",
    "L0", "L1", "L2", "L3", "ego", "chrome", "l2-results.json",
    "原始取证", "单责", "summary.html", "perf-report.html", "fail-on-blocker"
  ]) assert.ok(source.includes(term), `missing end-to-end rule: ${term}`);
  assert.match(source, /0 console\.error/);
  assert.match(source, /0 HTTP 5xx/);
});

test("End-to-end scripts are self-contained and no longer use the old name", (t) => {
  const probe = spawnSync("python3", ["--version"], { encoding: "utf8" });
  if (probe.error) {
    t.skip("python3 is not available");
    return;
  }
  for (const name of ["scripts/init_qa.py", "scripts/l2_check.py", "scripts/render_report.py"]) {
    const result = spawnSync("python3", ["-B", join(skillRoot, name), "--help"], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr + result.stdout);
  }
  for (const name of ["SKILL.md", "references/schema.md", "scripts/init_qa.py", "scripts/l2_check.py", "scripts/render_report.py"]) {
    assert.equal(read(name).includes("e2e-qa"), false, `old skill name remains in ${name}`);
  }
});
