/**
 * pstack 技能同步与安装脚本。
 *
 * 上游：https://github.com/cursor/plugins 仓库 pstack/skills/。
 * 清单：skills/pstack/skills.lock.json。新增技能先改清单，再跑 pull。
 *
 * 子命令（AI 可自主运行，无交互）：
 *   node scripts/pstack-sync.mjs check     比对本地与上游，输出差异，不写技能文件
 *   node scripts/pstack-sync.mjs pull      按清单拉取上游内容到 skills/pstack/
 *   node scripts/pstack-sync.mjs install   把 skills/pstack/ 安装到 ~/.claude/skills/
 *   node scripts/pstack-sync.mjs upgrade   pull + install 一次完成
 *
 * 上游获取方式：git 浅克隆到临时目录（${TMPDIR}/pstack-upstream）。
 * 目录存在且 10 分钟内克隆过则复用，否则重新克隆。不用 GitHub API，避免匿名限流。
 *
 * 规则：
 * - pull 只覆盖本清单管理的目录，文件内容与上游不一致时才改写。
 * - pull 不会删除本地多余文件；多余文件在 check 报告中标记 local-only。
 * - install 不覆盖 ~/.claude/skills/ 中已存在的同名技能，报告后跳过。
 * - 全程不执行 git 提交。退出码：0 成功，1 失败，2 有可升级内容（check 用）。
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { homedir, tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const lockPath = join(repoRoot, "skills/pstack/skills.lock.json");
const REUSE_MS = 10 * 60 * 1000;

function loadLock() {
  const lock = JSON.parse(readFileSync(lockPath, "utf8"));
  if (!Array.isArray(lock.skills) || !lock.skills.length) throw new Error("skills.lock.json 缺少 skills 数组。");
  return lock;
}

function run(command, args, opts = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...opts });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} 失败（退出码 ${result.status}）：${(result.stderr || result.stdout || "").trim()}`);
  }
  return result.stdout;
}

/** 浅克隆上游到临时目录。10 分钟内的克隆直接复用。返回上游 skills 目录路径。 */
function upstreamDir() {
  const cache = join(tmpdir(), "pstack-upstream");
  const stamp = join(cache, ".cloned-at");
  let fresh = false;
  try {
    fresh = Date.now() - statSync(stamp).mtimeMs < REUSE_MS;
  } catch {
    fresh = false;
  }
  if (!fresh) {
    run("rm", ["-rf", cache]);
    run("git", ["clone", "--depth", "1", "--filter=blob:none", "--sparse",
      "https://github.com/cursor/plugins.git", cache]);
    run("git", ["-C", cache, "sparse-checkout", "set", "pstack/skills"]);
    writeFileSync(stamp, new Date().toISOString());
  }
  return join(cache, "pstack/skills");
}

/** 列出目录全部文件（相对该目录），已排序。目录不存在返回空数组。 */
function listFiles(dir) {
  try {
    statSync(dir);
  } catch {
    return [];
  }
  const out = [];
  const walk = (path) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const child = join(path, entry.name);
      if (entry.isDirectory()) walk(child);
      else out.push(join(relative0(dir, path), entry.name));
    }
  };
  const relative0 = (from, to) => {
    // walk 只在 dir 内部递归，to 总是以 dir 开头；根目录返回空串
    return to === dir ? "" : to.slice(dir.length + 1);
  };
  walk(dir);
  return out.sort();
}

function sameBytes(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function readSafe(path) {
  try {
    return readFileSync(path);
  } catch {
    return null;
  }
}

/** check：逐技能比对本地与上游。 */
function check(skills, upDir) {
  const report = [];
  for (const skill of skills) {
    const localDir = join(repoRoot, "skills/pstack", skill);
    const upSkillDir = join(upDir, skill);
    const files = [];
    const seen = new Set();
    for (const rel of filterExcluded(skill, listFiles(upSkillDir))) {
      seen.add(rel);
      const local = readSafe(join(localDir, rel));
      const upstream = readSafe(join(upSkillDir, rel));
      const state = local === null ? "missing-local" : sameBytes(local, upstream) ? "same" : "diff";
      files.push({ path: rel, state });
    }
    for (const rel of listFiles(localDir)) {
      if (!seen.has(rel)) files.push({ path: rel, state: "local-only" });
    }
    report.push({ skill, files });
  }
  return report;
}

/** pull：把上游内容写入 skills/pstack/，只改有差异的文件。 */
function pull(skills, upDir) {
  const changed = [];
  for (const skill of skills) {
    const localDir = join(repoRoot, "skills/pstack", skill);
    const upSkillDir = join(upDir, skill);
    try {
      statSync(upSkillDir);
    } catch {
      throw new Error(`上游缺少技能：${skill}`);
    }
    for (const rel of filterExcluded(skill, listFiles(upSkillDir))) {
      const localPath = join(localDir, rel);
      const content = readFileSync(join(upSkillDir, rel));
      if (sameBytes(readSafe(localPath) ?? Buffer.alloc(0), content)) continue;
      mkdirSync(dirname(localPath), { recursive: true });
      writeFileSync(localPath, content);
      changed.push(`skills/pstack/${skill}/${rel}`);
    }
  }
  return changed;
}

/** install：安装到 ~/.claude/skills/，已存在的跳过。 */
function install(skills) {
  const target = join(homedir(), ".claude", "skills");
  const installed = [];
  const skipped = [];
  for (const skill of skills) {
    const src = join(repoRoot, "skills/pstack", skill);
    const dest = join(target, skill);
    let exists = false;
    try {
      exists = statSync(dest).isDirectory();
    } catch {
      exists = false;
    }
    if (exists) {
      skipped.push(dest);
      continue;
    }
    run("cp", ["-R", src, dest]);
    installed.push(dest);
  }
  return { installed, skipped, target };
}

const command = process.argv[2];
const lock = loadLock();
const skills = lock.skills;
const excludePrefixes = (lock.exclude ?? []).map((entry) => `skills/pstack/${entry}`);

/** 过滤掉清单 exclude 中的上游路径。输入为相对于技能目录的路径数组（如 scripts/test/a.ts）。 */
function filterExcluded(skill, paths) {
  return paths.filter((rel) => {
    const full = `skills/pstack/${skill}/${rel}`;
    return !excludePrefixes.some((prefix) => full === prefix || full.startsWith(`${prefix}/`));
  });
}

if (command === "check") {
  const report = check(skills, upstreamDir());
  const upgradable = report.filter((r) => r.files.some((f) => f.state === "diff" || f.state === "missing-local"));
  console.log(JSON.stringify({ command, upgradable: upgradable.length > 0, report }, null, 2));
  process.exitCode = upgradable.length ? 2 : 0;
} else if (command === "pull") {
  const changed = pull(skills, upstreamDir());
  console.log(JSON.stringify({ command, changed }, null, 2));
} else if (command === "install") {
  const result = install(skills);
  console.log(JSON.stringify({ command, ...result }, null, 2));
} else if (command === "upgrade") {
  const changed = pull(skills, upstreamDir());
  const result = install(skills);
  console.log(JSON.stringify({ command, changed, ...result }, null, 2));
} else {
  console.error("用法：node scripts/pstack-sync.mjs <check|pull|install|upgrade>");
  process.exitCode = 1;
}
