import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
const skillRoot = join(repo, "skills/fx-write-style");
const read = name => readFileSync(join(skillRoot, name), "utf8");

test("Writing skill has discoverable metadata and one-level local references", () => {
  const source = read("SKILL.md");
  assert.match(source, /^---\nname: fx-write-style\ndescription: .+\n---\n/);
  assert.match(source, /写作方法/);
  assert.ok(source.split("\n").length < 500);
  for (const match of source.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1].split("#")[0];
    if (/^(https?:|#)/.test(target)) continue;
    assert.equal(existsSync(join(skillRoot, target)), true, `missing reference: ${target}`);
  }
});

test("Writing skill covers reader, purpose, genre, method and revision", () => {
  const source = read("SKILL.md");
  for (const term of [
    "读者", "目的", "文体", "审题", "立意", "选材", "提纲", "起草", "修改",
    "说明文", "议论文", "应用文", "复盘", "范文", "修改三遍",
    "选材积木", "金字塔", "问题-后果-解法", "跨域类比", "论据库",
  ]) assert.ok(source.includes(term), `missing writing rule: ${term}`);
  assert.match(source, /一段只以一种方式为主/);
  assert.match(source, /内容.*结构.*语言/s);
  assert.match(source, /追问“为什么”/);
  assert.match(source, /类比在哪儿失效/);
});

test("Writing examples show complete skeletons for three genres", () => {
  const source = read("examples.md");
  for (const term of [
    "方案论证", "操作说明", "事故复盘",
    "主张", "证据", "约束", "反例",
    "对象与边界", "顺序", "方法", "异常",
    "时间线", "原因", "措施",
  ]) assert.ok(source.includes(term), `missing example: ${term}`);
});
