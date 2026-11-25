/**
 * 发布脚本。规则见 RELEASE.md。
 *
 * 子命令：
 *   node scripts/release.mjs check [版本]   预检，不写任何文件
 *   node scripts/release.mjs bump <版本>    预检 + 写 package.json + 打印 git 命令清单
 *
 * 预检：npm run typecheck、npm test、版本号合法且大于当前、tag 不存在。
 * 红线：本脚本不执行 git commit、git tag、git push。命令清单由 23.yyf 人工执行。
 * 退出码：0 成功，1 失败。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const packagePath = join(repoRoot, "package.json");
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

function readVersion() {
  return JSON.parse(readFileSync(packagePath, "utf8")).version;
}

function parseVersion(text) {
  const match = SEMVER_RE.exec(String(text ?? "").trim());
  if (!match) return null;
  return match.slice(1).map(Number);
}

/** 严格大于比较。入参为 [主, 次, 修] 数字数组。 */
function greaterThan(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

function run(command, args) {
  return spawnSync(command, args, { cwd: repoRoot, encoding: "utf8" });
}

/** tag refs/tags/v<版本> 是否已存在。 */
function tagExists(version) {
  return run("git", ["rev-parse", "-q", "--verify", `refs/tags/v${version}`]).status === 0;
}

/** 预检。全部通过返回 true；否则打印原因并返回 false。 */
function precheck(target) {
  let ok = true;
  for (const [name, args] of [["npm", ["run", "typecheck"]], ["npm", ["test"]]]) {
    const result = run(name, args);
    if (result.status !== 0) {
      console.error(`预检失败：${name} ${args.join(" ")} 退出码 ${result.status}。`);
      ok = false;
    }
  }
  if (target) {
    const next = parseVersion(target);
    if (!next) {
      console.error(`预检失败：版本号 ${target} 不是 主.次.修订 形式。`);
      ok = false;
    } else {
      const current = parseVersion(readVersion());
      if (!greaterThan(next, current)) {
        console.error(`预检失败：${target} 必须大于当前版本 ${current.join(".")}。`);
        ok = false;
      }
      if (tagExists(target)) {
        console.error(`预检失败：tag v${target} 已存在。`);
        ok = false;
      }
    }
  }
  return ok;
}

function printCommands(version) {
  console.log(`预检通过。请 23.yyf 按序执行下列命令（脚本不代跑 git 写操作）：`);
  console.log("");
  console.log(`  git status --short                      # 先核对改动范围，确认无无关文件`);
  console.log(`  git add -A`);
  console.log(`  git commit -m "[chore] 发布 ${version}"`);
  console.log(`  git tag -a v${version} -m "23_agents ${version}"`);
  console.log(`  git push gitee main --follow-tags`);
  console.log(`  git push origin main --follow-tags`);
}

const [, , command, target] = process.argv;

if (command === "check") {
  process.exitCode = precheck(target) ? 0 : 1;
} else if (command === "bump") {
  if (!target) {
    console.error("用法：node scripts/release.mjs bump <版本>");
    process.exitCode = 1;
  } else if (!precheck(target)) {
    process.exitCode = 1;
  } else {
    const pkg = JSON.parse(readFileSync(packagePath, "utf8"));
    pkg.version = target;
    writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);
    console.log(`package.json 版本已写为 ${target}。`);
    printCommands(target);
  }
} else {
  console.error("用法：node scripts/release.mjs <check [版本]|bump <版本>>");
  process.exitCode = 1;
}
