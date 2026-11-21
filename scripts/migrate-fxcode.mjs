/**
 * 工程目录迁移脚本：.fxcode → .fxcode，harness 文档从 docs 迁出。
 *
 * 不删除旧路径。复制、替换后由 23.yyf 手工确认并删除旧路径。
 * 每次运行先检查目标路径：若 .fxcode 已存在则拒绝执行，防止覆盖。
 */
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.cwd());
const target = join(root, ".fxcode");
if (exists(target)) throw new Error(".fxcode 已存在。迁移脚本拒绝覆盖已有目录。");

// 旧路径 → 新路径。只复制，不移动。
const moves = [
  [".fxcode", ".fxcode"],
  ["docs/01-product", ".fxcode/product"],
  ["docs/03-features", ".fxcode/features"],
];

// 商务文档空目录。保留 .gitkeep，明确目录用途。
const businessDirs = [
  "docs/bidding",
  "docs/proposal",
  "docs/solution",
  "docs/communication",
  "docs/research",
];

// 文本替换顺序。先替换更具体的 docs 路径，再替换 .fxcode。
const replacements = [
  ["docs/03-features", ".fxcode/features"],
  ["docs/01-product", ".fxcode/product"],
  [".fxcode", ".fxcode"],
  ["dev-.fxcode/team.md", "dev-team.md"],
  ["dev-.fxcode/team.md", "dev-team.md"],
];

// 不参与文本替换的二进制与构建目录。
const skipDirs = new Set([".git", "node_modules", "dist"]);
const skipExt = new Set([".png", ".jpg", ".jpeg", ".gif", ".ico", ".pdf", ".zip", ".gz", ".woff", ".woff2", ".ttf"]);

function exists(path) {
  try {
    statSync(path);
    return true;
  } catch {
    return false;
  }
}

for (const [source, destination] of moves) {
  const from = join(root, source);
  if (!exists(from)) throw new Error(`缺少源目录：${source}`);
  cpSync(from, destination, { recursive: true });
}

for (const dir of businessDirs) {
  const path = join(root, dir);
  mkdirSync(path, { recursive: true });
  writeFileSync(join(path, ".gitkeep"), "", "utf8");
}

const changed = [];
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue;
      walk(path);
      continue;
    }
    if (!entry.isFile() || skipExt.has(entry.name.slice(entry.name.lastIndexOf(".")))) continue;
    let text;
    try {
      text = readFileSync(path, "utf8");
    } catch {
      continue;
    }
    let next = text;
    for (const [from, to] of replacements) next = next.replaceAll(from, to);
    if (next === text) continue;
    writeFileSync(path, next, "utf8");
    changed.push(path.slice(root.length + 1).split("\\").join("/"));
  }
}

walk(root);
console.log(JSON.stringify({
  copied: moves.map(([source, destination]) => `${source} -> ${destination}`),
  businessDirs,
  changedFiles: changed.length,
  changed: changed.slice(0, 20),
}, null, 2));
