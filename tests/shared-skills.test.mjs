import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runSharedSkills, hasSharedSkill } from "../harness/dist/shared-skills.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));

// 与实现同一口径：顶层带 SKILL.md 的目录，加上分组目录下的子技能。
function catalogCount(bundle) {
  const source = join(bundle, "skills");
  let total = 0;
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (existsSync(join(source, entry.name, "SKILL.md"))) total++;
    else for (const child of readdirSync(join(source, entry.name), { withFileTypes: true })) {
      if (child.isDirectory() && existsSync(join(source, entry.name, child.name, "SKILL.md"))) total++;
    }
  }
  return total;
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "fxcode-shared-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, "user");
  mkdirSync(home);
  const bundle = join(root, "bundle");
  cpSync(join(repo, "skills"), join(bundle, "skills"), { recursive: true });
  const dest = join(home, ".agents/skills");
  const run = (names, check = false) => runSharedSkills(bundle, "codex", names, check, home);
  return { home, bundle, dest, run };
}

test("User preview is read-only and default install covers every packaged skill", t => {
  const { home, bundle, dest, run } = fixture(t);
  const total = catalogCount(bundle);
  assert.equal(run([], true).planned.length, total);
  assert.equal(existsSync(dest), false);
  assert.equal(run([]).installed.length, total);
  assert.deepEqual(run([]).installed, []);
  for (const name of ["frontend-design", "fx-ui", "fx-log", "fx-team", "fx-dispatch", "fx-user-manual", "fx-write-style", "fx-e2e-test"]) {
    assert.equal(hasSharedSkill("codex", name, bundle, home), true, name);
  }
  assert.equal(existsSync(join(dest, "frontend-design/LICENSE.txt")), true);
  assert.equal(existsSync(join(dest, "fx-ui/reference.md")), true);
  assert.equal(existsSync(join(dest, "fx-log/reference.md")), true);
  assert.equal(existsSync(join(dest, "fx-user-manual/templates/manual.html")), true);
  assert.equal(existsSync(join(dest, "fx-team/SKILL.md")), true);
});

test("Legacy skill names are deleted before the new name is installed", t => {
  const { bundle, dest, run } = fixture(t);
  run(["fx-deconstruct"]);
  const current = join(dest, "fx-deconstruct");
  const legacy = join(dest, "deconstruct");
  renameSync(current, legacy);
  // 旧名目录的内容和归属记录都不参与判断：先删除，再按新名安装。
  writeFileSync(join(legacy, "SKILL.md"), "local edit");
  writeFileSync(join(legacy, "notes.md"), "local notes");
  const preview = run([], true);
  assert.deepEqual(preview.removed, [".agents/skills/deconstruct"]);
  assert.ok(preview.planned.includes("fx-deconstruct"));
  assert.equal(existsSync(legacy), true);
  assert.equal(existsSync(current), false);

  const report = run([]);
  assert.deepEqual(report.removed, [".agents/skills/deconstruct"]);
  assert.ok(report.installed.includes("fx-deconstruct"));
  assert.equal(existsSync(legacy), false);
  assert.deepEqual(readFileSync(join(current, "SKILL.md")), readFileSync(join(bundle, "skills/fx-deconstruct/SKILL.md")));
  assert.deepEqual(run([]).removed, []);
});

test("User upgrade deletes old names that carry no ownership record", t => {
  const { dest, run } = fixture(t);
  for (const name of ["fxcode-spec", "e2e-qa", "doc-style"]) {
    mkdirSync(join(dest, name), { recursive: true });
    writeFileSync(join(dest, name, "SKILL.md"), "old copy");
  }
  const report = run([]);
  assert.deepEqual([...report.removed].sort(), [".agents/skills/doc-style", ".agents/skills/e2e-qa", ".agents/skills/fxcode-spec"]);
  for (const name of ["fx-spec", "fx-e2e-test", "fx-write-style"]) assert.ok(report.installed.includes(name), name);
  for (const name of ["fxcode-spec", "e2e-qa", "doc-style"]) assert.equal(existsSync(join(dest, name)), false);
  assert.ok(existsSync(join(dest, "fx-spec/SKILL.md")));
  assert.throws(() => run(["fxcode-spec"]), /已改名/);
});

test("Same names are overwritten: local edits, foreign copies and links are replaced", t => {
  const { bundle, dest, run } = fixture(t);
  run(["frontend-design", "fx-deconstruct"]);
  writeFileSync(join(dest, "frontend-design/local.txt"), "notes");
  mkdirSync(join(dest, "fx-user-manual"));
  writeFileSync(join(dest, "fx-user-manual/SKILL.md"), "user authored");
  writeFileSync(join(bundle, "skills/fx-deconstruct/SKILL.md"), "new package revision");
  symlinkSync(join(bundle, "skills/fx-team"), join(dest, "fx-team"), "junction");
  const report = run([]);
  assert.equal(report.conflicts.length, 0);
  for (const name of ["frontend-design", "fx-deconstruct", "fx-team", "fx-user-manual"]) {
    assert.ok(report.updated.includes(name), name);
  }
  assert.equal(existsSync(join(dest, "frontend-design/local.txt")), false);
  assert.equal(readFileSync(join(dest, "fx-deconstruct/SKILL.md"), "utf8"), "new package revision");
  assert.deepEqual(readFileSync(join(dest, "fx-user-manual/SKILL.md")), readFileSync(join(bundle, "skills/fx-user-manual/SKILL.md")));
  assert.equal(statSync(join(dest, "fx-team")).isDirectory(), true);
  assert.equal(statSync(join(dest, "fx-team")).isSymbolicLink(), false);
});

test("User installation preserves executable helpers and rejects invalid skill names", t => {
  const { dest, run } = fixture(t);
  assert.deepEqual(run(["statechart"]).installed, ["statechart"]);
  assert.ok(existsSync(join(dest, "statechart/references/render.md")));
  if (process.platform !== "win32") assert.ok(statSync(join(dest, "statechart/scripts/statechart")).mode & 0o100);
  assert.deepEqual(run(["fx-e2e-test"]).installed, ["fx-e2e-test"]);
  assert.ok(existsSync(join(dest, "fx-e2e-test/scripts/init_qa.py")));
  assert.ok(existsSync(join(dest, "fx-e2e-test/scripts/render_report.py")));
  assert.throws(() => run(["../../outside"]));
});

test("A matching external skill is reused and a changed package overwrites it", t => {
  const { home, bundle, dest, run } = fixture(t);
  mkdirSync(dest, { recursive: true });
  cpSync(join(bundle, "skills/fx-deconstruct"), join(dest, "fx-deconstruct"), { recursive: true });
  assert.deepEqual(run(["fx-deconstruct"]).reused, ["fx-deconstruct"]);
  assert.equal(hasSharedSkill("codex", "fx-deconstruct", bundle, home), true);
  writeFileSync(join(bundle, "skills/fx-deconstruct/SKILL.md"), "new revision");
  const report = run(["fx-deconstruct"]);
  assert.deepEqual(report.updated, ["fx-deconstruct"]);
  assert.equal(report.conflicts.length, 0);
  assert.equal(readFileSync(join(dest, "fx-deconstruct/SKILL.md"), "utf8"), "new revision");
});

test("The six shared-directory hosts reuse one copy and Claude uses its own directory", t => {
  const { bundle, home } = fixture(t);
  for (const [i, host] of ["codex", "cursor", "gemini", "opencode", "copilot", "grok"].entries()) {
    const result = runSharedSkills(bundle, host, ["fx-deconstruct"], false, home);
    assert.deepEqual(i === 0 ? result.installed : result.reused, ["fx-deconstruct"]);
  }
  assert.deepEqual(runSharedSkills(bundle, "claude-code", ["fx-deconstruct"], false, home).installed, ["fx-deconstruct"]);
});