import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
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
  assert.equal(hasSharedSkill("codex", "ui-design-system", bundle, home), true);
  assert.equal(hasSharedSkill("codex", "fx-log", bundle, home), true);
  assert.equal(existsSync(join(dest, "frontend-design/LICENSE.txt")), true);
  assert.equal(existsSync(join(dest, "ui-design-system/reference.md")), true);
  assert.equal(existsSync(join(dest, "ui-design-system/tokens.json")), true);
  assert.equal(existsSync(join(dest, "ui-design-system/presets/_template/design.md")), true);
  assert.equal(existsSync(join(dest, "fx-log/reference.md")), true);
  assert.equal(existsSync(join(dest, "fx-log/examples.md")), true);
  assert.equal(existsSync(join(dest, "fxcode-team")), false);
});
test("User upgrade preserves foreign and locally edited skills and updates a clean managed skill", t => {
  const { bundle, dest, run } = fixture(t);
  run(["frontend-design", "deconstruct"]);
  mkdirSync(join(dest, "user-manual"));
  writeFileSync(join(dest, "user-manual/SKILL.md"), "user authored");
  writeFileSync(join(dest, "frontend-design/local.txt"), "notes");
  writeFileSync(join(bundle, "skills/deconstruct/SKILL.md"), "new package revision");
  const report = run([], true);
  assert.deepEqual(report.updated, ["deconstruct"]);
  assert.equal(report.conflicts.some(c => c.skill === "frontend-design"), true);
  assert.equal(readFileSync(join(dest, "frontend-design/local.txt"), "utf8"), "notes");
  assert.equal(readFileSync(join(dest, "deconstruct/SKILL.md"), "utf8"), "new package revision");
  assert.equal(run(["user-manual"], true).conflicts.length, 1);
  assert.equal(readFileSync(join(dest, "user-manual/SKILL.md"), "utf8"), "user authored");
});
test("User installation preserves executable helpers and rejects invalid skill names", t => {
  const { dest, run } = fixture(t);
  assert.deepEqual(run(["statechart"]).installed, ["statechart"]);
  assert.ok(existsSync(join(dest, "statechart/references/render.md")));
  if (process.platform !== "win32") assert.ok(statSync(join(dest, "statechart/scripts/statechart")).mode & 0o100);
  assert.throws(() => run(["../../outside"]));
});
test("A matching external skill can be reused without taking ownership", t => {
  const { home, bundle, dest, run } = fixture(t);
  mkdirSync(dest, { recursive: true });
  cpSync(join(bundle, "skills/deconstruct"), join(dest, "deconstruct"), { recursive: true });
  assert.deepEqual(run(["deconstruct"]).reused, ["deconstruct"]);
  assert.equal(hasSharedSkill("codex", "deconstruct", bundle, home), true);
  writeFileSync(join(bundle, "skills/deconstruct/SKILL.md"), "new revision");
  assert.deepEqual(run([], true).updated, []);
  assert.equal(run(["deconstruct"], true).conflicts.length, 1);
});

test("Explicit adoption enables later updates and protects unrelated content and links", t => {
  const { home, bundle, dest, run } = fixture(t);
  mkdirSync(dest, { recursive: true });
  cpSync(join(bundle, "skills/deconstruct"), join(dest, "deconstruct"), {recursive: true});
  const adopt = (names, check = false) => runSharedSkills(bundle, "codex", names, true, check, true, home);
  assert.throws(() => adopt([]));
  assert.deepEqual(adopt(["deconstruct"], true).planned, ["deconstruct"]);
  assert.deepEqual(adopt(["deconstruct"]).adopted, ["deconstruct"]);
  writeFileSync(join(bundle, "skills/deconstruct/SKILL.md"), "next");
  assert.deepEqual(run([], true).updated, ["deconstruct"]);
  cpSync(join(bundle, "skills/user-manual"), join(dest, "user-manual"), {recursive: true});
  writeFileSync(join(dest, "user-manual/extra"), "user");
  assert.equal(adopt(["user-manual"]).conflicts.length, 1);
  symlinkSync(join(bundle, "skills/frontend-design"), join(dest, "frontend-design"), "junction");
  assert.equal(adopt(["frontend-design"]).conflicts.length, 1);
  assert.equal(existsSync(join(bundle, "skills/frontend-design/.fxcode-managed.json")), false);
});

test("The six shared-directory hosts reuse one copy and Claude uses its own directory", t => {
  const { bundle, home } = fixture(t);
  for (const [i, host] of ["codex", "cursor", "gemini", "opencode", "copilot", "grok"].entries()) {
    const result = runSharedSkills(bundle, host, ["deconstruct"], false, false, false, home);
    assert.deepEqual(i === 0 ? result.installed : result.reused, ["deconstruct"]);
  }
  assert.deepEqual(runSharedSkills(bundle, "claude-code", ["deconstruct"], false, false, false, home).installed, ["deconstruct"]);
});
