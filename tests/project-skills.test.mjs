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
  for (const name of ["doc-style", "fxcode-team", "fxcode-dispatch"]) {
    assert.ok(existsSync(join(project, ".fxcode/skills", name, "SKILL.md")));
  }
  run(project, "--upgrade");
  assert.equal(existsSync(body), false);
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
