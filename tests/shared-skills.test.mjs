import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runSharedSkills, hasSharedSkill } from "../harness/dist/shared-skills.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "fxcode-shared-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, "user");
  mkdirSync(home);
  const bundle = join(root, "bundle");
  cpSync(join(repo, "skills"), join(bundle, "skills"), { recursive: true });
  const dest = join(home, ".agents/skills");
  const run = (names, upgrade = false, check = false) => runSharedSkills(bundle, "codex", names, upgrade, check, false, home);
  return { home, bundle, dest, run };
}
test("User preview is read-only and default install is repeatable", t => {
  const { home, bundle, dest, run } = fixture(t);
  assert.equal(run([], false, true).planned.length, 7);
  assert.equal(existsSync(dest), false);
  assert.equal(run([]).installed.length, 7);
  assert.deepEqual(run([]).installed, []);
  assert.equal(hasSharedSkill("codex", "frontend-design", bundle, home), true);
  assert.equal(hasSharedSkill("codex", "fx-ui", bundle, home), true);
  assert.equal(hasSharedSkill("codex", "fx-log", bundle, home), true);
  assert.equal(existsSync(join(dest, "frontend-design/LICENSE.txt")), true);
  assert.equal(existsSync(join(dest, "fx-ui/reference.md")), true);
  assert.equal(existsSync(join(dest, "fx-ui/tokens.json")), true);
  assert.equal(existsSync(join(dest, "fx-ui/presets/_template/design.md")), true);
  assert.equal(existsSync(join(dest, "fx-log/reference.md")), true);
  assert.equal(existsSync(join(dest, "fx-log/examples.md")), true);
  assert.equal(existsSync(join(dest, "fx-team")), false);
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
  const preview = run([], true, true);
  assert.deepEqual(preview.removed, [".agents/skills/deconstruct"]);
  assert.ok(preview.planned.includes("fx-deconstruct"));
  assert.equal(existsSync(legacy), true);
  assert.equal(existsSync(current), false);

  const report = run([], true);
  assert.deepEqual(report.removed, [".agents/skills/deconstruct"]);
  assert.deepEqual(report.installed, ["fx-deconstruct"]);
  assert.equal(existsSync(legacy), false);
  assert.deepEqual(readFileSync(join(current, "SKILL.md")), readFileSync(join(bundle, "skills/fx-deconstruct/SKILL.md")));
  assert.deepEqual(run([], true).removed, []);
});
test("User upgrade deletes old names that carry no ownership record", t => {
  const { dest, run } = fixture(t);
  for (const name of ["fxcode-spec", "e2e-qa", "doc-style"]) {
    mkdirSync(join(dest, name), { recursive: true });
    writeFileSync(join(dest, name, "SKILL.md"), "old copy");
  }
  const report = run([], true);
  assert.deepEqual([...report.removed].sort(), [".agents/skills/doc-style", ".agents/skills/e2e-qa", ".agents/skills/fxcode-spec"]);
  assert.deepEqual(report.installed, ["fx-spec", "fx-e2e-test"]);
  for (const name of ["fxcode-spec", "e2e-qa", "doc-style"]) assert.equal(existsSync(join(dest, name)), false);
  assert.ok(existsSync(join(dest, "fx-spec/SKILL.md")));
  assert.throws(() => run(["fxcode-spec"]), /已改名/);
});

test("User upgrade preserves foreign and locally edited skills and updates a clean managed skill", t => {
  const { bundle, dest, run } = fixture(t);
  run(["frontend-design", "fx-deconstruct"]);
  mkdirSync(join(dest, "fx-user-manual"));
  writeFileSync(join(dest, "fx-user-manual/SKILL.md"), "user authored");
  writeFileSync(join(dest, "frontend-design/local.txt"), "notes");
  writeFileSync(join(bundle, "skills/fx-deconstruct/SKILL.md"), "new package revision");
  const report = run([], true);
  assert.deepEqual(report.updated, ["fx-deconstruct"]);
  assert.equal(report.conflicts.some(c => c.skill === "frontend-design"), true);
  assert.equal(readFileSync(join(dest, "frontend-design/local.txt"), "utf8"), "notes");
  assert.equal(readFileSync(join(dest, "fx-deconstruct/SKILL.md"), "utf8"), "new package revision");
  assert.equal(run(["fx-user-manual"], true).conflicts.length, 1);
  assert.equal(readFileSync(join(dest, "fx-user-manual/SKILL.md"), "utf8"), "user authored");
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
test("A matching external skill can be reused without taking ownership", t => {
  const { home, bundle, dest, run } = fixture(t);
  mkdirSync(dest, { recursive: true });
  cpSync(join(bundle, "skills/fx-deconstruct"), join(dest, "fx-deconstruct"), { recursive: true });
  assert.deepEqual(run(["fx-deconstruct"]).reused, ["fx-deconstruct"]);
  assert.equal(hasSharedSkill("codex", "fx-deconstruct", bundle, home), true);
  writeFileSync(join(bundle, "skills/fx-deconstruct/SKILL.md"), "new revision");
  assert.deepEqual(run([], true).updated, []);
  assert.equal(run(["fx-deconstruct"], true).conflicts.length, 1);
});

test("Explicit adoption enables later updates and protects unrelated content and links", t => {
  const { home, bundle, dest, run } = fixture(t);
  mkdirSync(dest, { recursive: true });
  cpSync(join(bundle, "skills/fx-deconstruct"), join(dest, "fx-deconstruct"), {recursive: true});
  const adopt = (names, check = false) => runSharedSkills(bundle, "codex", names, true, check, true, home);
  assert.throws(() => adopt([]));
  assert.deepEqual(adopt(["fx-deconstruct"], true).planned, ["fx-deconstruct"]);
  assert.deepEqual(adopt(["fx-deconstruct"]).adopted, ["fx-deconstruct"]);
  writeFileSync(join(bundle, "skills/fx-deconstruct/SKILL.md"), "next");
  assert.deepEqual(run([], true).updated, ["fx-deconstruct"]);
  cpSync(join(bundle, "skills/fx-user-manual"), join(dest, "fx-user-manual"), {recursive: true});
  writeFileSync(join(dest, "fx-user-manual/extra"), "user");
  assert.equal(adopt(["fx-user-manual"]).conflicts.length, 1);
  symlinkSync(join(bundle, "skills/frontend-design"), join(dest, "frontend-design"), "junction");
  assert.equal(adopt(["frontend-design"]).conflicts.length, 1);
  assert.equal(existsSync(join(bundle, "skills/frontend-design/.fxcode-managed.json")), false);
});

test("The six shared-directory hosts reuse one copy and Claude uses its own directory", t => {
  const { bundle, home } = fixture(t);
  for (const [i, host] of ["codex", "cursor", "gemini", "opencode", "copilot", "grok"].entries()) {
    const result = runSharedSkills(bundle, host, ["fx-deconstruct"], false, false, false, home);
    assert.deepEqual(i === 0 ? result.installed : result.reused, ["fx-deconstruct"]);
  }
  assert.deepEqual(runSharedSkills(bundle, "claude-code", ["fx-deconstruct"], false, false, false, home).installed, ["fx-deconstruct"]);
});
