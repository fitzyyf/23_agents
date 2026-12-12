import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const pkg = fileURLToPath(new URL("../", import.meta.url));
const installer = join(pkg, "harness/dist/install.mjs");
const skill = "frontend-design";

function fixture(t) {
  const temp = mkdtempSync(join(tmpdir(), "fxcode-project-scope-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const project = join(temp, "project");
  const home = join(temp, "user");
  mkdirSync(project);
  mkdirSync(home);
  function run(...args) {
    const result = spawnSync(process.execPath, [installer, ...args], {
      cwd: project, env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    return JSON.parse(result.stdout);
  }
  run(project, "--agent", "codex");
  const body = join(project, ".fxcode", "skills", skill);
  function oldEntry(host) {
    mkdirSync(dirname(body), { recursive: true });
    if (!existsSync(body)) cpSync(join(pkg, "skills", skill), body, { recursive: true });
    const link = join(project, host, "skills", skill);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(relative(dirname(link), body), link, "junction");
    return link;
  }
  return { project, home, body, run, oldEntry };
}

test("Project installation and subsequent upgrades leave common skills out of the project", t => {
  const { project, body, run } = fixture(t);
  assert.equal(existsSync(body), false);
  for (const name of ["fx-write-style", "fx-team", "fx-dispatch"]) {
    assert.ok(existsSync(join(project, ".fxcode/skills", name, "SKILL.md")));
  }
  for (const name of ["doc-style", "fxcode-team", "fxcode-dispatch"]) {
    assert.equal(existsSync(join(project, ".fxcode/skills", name)), false);
  }
  run(project, "--upgrade");
  assert.equal(existsSync(body), false);
});

const legacyRoot = join(pkg, "tests/fixtures/legacy-project-skills");
function installLegacy(project, name) {
  const body = join(project, ".fxcode/skills", name);
  rmSync(body, { recursive: true, force: true });
  cpSync(join(legacyRoot, name), body, { recursive: true });
  for (const host of [".codex", ".claude"]) {
    const link = join(project, host, "skills", name);
    rmSync(link, { force: true });
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(relative(dirname(link), body), link, "junction");
  }
  return body;
}

test("Project upgrade retires verified legacy skill bodies and host entries", t => {
  const { project, run } = fixture(t);
  const bodies = ["doc-style", "fxcode-team", "fxcode-dispatch"].map((name) => installLegacy(project, name));
  const report = run(project, "--upgrade");
  for (const body of bodies) assert.equal(existsSync(body), false);
  for (const name of ["doc-style", "fxcode-team", "fxcode-dispatch"]) {
    for (const host of [".codex", ".claude"]) {
      assert.equal(existsSync(join(project, host, "skills", name)), false);
    }
  }
  for (const name of ["fx-write-style", "fx-team", "fx-dispatch"]) {
    assert.ok(existsSync(join(project, ".fxcode/skills", name, "SKILL.md")));
  }
  assert.ok(report.skillMigration.removed.includes(".fxcode/skills/doc-style"));
});

test("Changed legacy project skills and their entries survive upgrade", t => {
  const { project, run } = fixture(t);
  const body = installLegacy(project, "doc-style");
  writeFileSync(join(body, "notes.md"), "local notes");
  const report = run(project, "--upgrade");
  assert.equal(existsSync(body), true);
  assert.equal(readFileSync(join(body, "notes.md"), "utf8"), "local notes");
  assert.ok(report.skillMigration.retained.some(({ name }) => name === ".fxcode/skills/doc-style"));
  assert.ok(lstatSync(join(project, ".codex/skills/doc-style")).isSymbolicLink());
});

test("Project upgrade previews verified old entries, protects other hosts and leaves user skills installed", t => {
  const { project, home, body, run, oldEntry } = fixture(t);
  const claude = oldEntry(".claude");
  const codex = oldEntry(".codex");
  run("--global", "--agent", "claude-code", "--skill", skill);
  const globalSkill = join(home, ".claude/skills", skill, "SKILL.md");
  const original = readFileSync(globalSkill);
  const preview = run(project, "--upgrade", "--check");
  assert.ok(preview.skillMigration.removed.includes(`.claude/skills/${skill}`));
  assert.ok(lstatSync(claude).isSymbolicLink());
  run(project, "--upgrade");
  assert.equal(existsSync(claude), false);
  assert.ok(lstatSync(codex).isSymbolicLink());
  assert.ok(existsSync(body));
  run("--global", "--agent", "codex", "--skill", skill);
  run(project, "--upgrade");
  assert.equal(existsSync(codex), false);
  assert.equal(existsSync(body), false);
  assert.deepEqual(run(project, "--upgrade", "--check").skillMigration.removed, []);
  run(project, "--uninstall");
  assert.deepEqual(readFileSync(globalSkill), original);
});

test("Extra files and unknown project entries survive migration", t => {
  const { project, body, run, oldEntry } = fixture(t);
  const link = oldEntry(".claude");
  run("--global", "--agent", "claude-code", "--skill", skill);
  const local = join(body, "notes.md");
  writeFileSync(local, "local notes");
  const report = run(project, "--upgrade");
  assert.ok(report.skillMigration.retained.length);
  assert.equal(readFileSync(local, "utf8"), "local notes");
  assert.ok(lstatSync(link).isSymbolicLink());
});
