import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
const skillRoot = join(repo, "skills/ui-design-system");
const read = name => readFileSync(join(skillRoot, name), "utf8");

test("Skill has discoverable metadata and one-level local references", () => {
  const source = read("SKILL.md");
  assert.match(source, /^---\nname: ui-design-system\ndescription: .+\n---\n/);
  assert.match(source, /UI 规范/);
  assert.match(source, /P4a/);
  assert.ok(source.split("\n").length < 500);
  for (const match of source.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1];
    if (/^(https?:|#)/.test(target)) continue;
    assert.equal(existsSync(join(skillRoot, target)), true, `missing reference: ${target}`);
  }
});

test("Skill covers foundations, components, patterns, visualization, copy and governance", () => {
  const source = [read("SKILL.md"), read("reference.md"), read("template.md")].join("\n");
  for (const term of [
    "设计理念", "视觉方向", "颜色", "字体", "栅格", "图标", "设计令牌", "统一组件库",
    "设计模式", "布局操作", "指标", "图表", "动效", "界面文案", "国际化", "可访问性", "治理"
  ]) assert.ok(source.includes(term), `missing scope: ${term}`);
  for (const artifact of [
    "design-system.md", "visual-direction.md", "visual-pilot.html", "foundations.md", "motion.md", "tokens.json", "components/",
    "patterns.md", "visualization.md", "copy.md", "i18n.md", "evaluation.md"
  ]) assert.ok(source.includes(artifact), `missing artifact: ${artifact}`);
});

test("Components require wireframes, states, interactions and accessible alternatives", () => {
  const source = [read("SKILL.md"), read("components.md"), read("template.md"), read("examples.md")].join("\n");
  assert.match(source, /结构线框图/);
  assert.match(source, /响应式布局.*线框图/);
  assert.match(source, /操作前、操作中和操作后/);
  assert.match(source, /```mermaid/);
  for (const term of ["悬停", "焦点", "禁用", "键盘", "触控", "屏幕阅读器"]) {
    assert.ok(source.includes(term), `missing component rule: ${term}`);
  }
});

test("Visual direction and motion require evidence, pilots and reduced-motion behavior", () => {
  const source = [read("SKILL.md"), read("reference.md"), read("motion.md"), read("template.md")].join("\n");
  for (const term of ["两套有差异的视觉方向", "visual-pilot.html", "审美评审", "动效分镜", "打断", "逆转", "prefers-reduced-motion", "减少动态效果"]) {
    assert.ok(source.includes(term), `missing visual or motion rule: ${term}`);
  }
  assert.match(source, /不得只根据 CSS 代码声称动效流畅/);
});

test("Content rules cover interface copy and internationalization standards", () => {
  const source = read("content.md");
  for (const term of ["BCP 47", "ICU MessageFormat", "Unicode CLDR", "伪本地化", "双向文字", "缺失翻译"]) {
    assert.ok(source.includes(term), `missing content rule: ${term}`);
  }
  assert.match(source, /不用字符串拼接组成句子/);
  assert.match(source, /不硬编码可翻译正文/);
});

test("Preset directories are copyable without an index or silent selection", () => {
  const guide = read("presets/README.md");
  const template = read("presets/_template/design.md");
  const skill = read("SKILL.md");
  assert.match(guide, /不需要登记索引/);
  assert.match(guide, /\.fxcode\/product\/ui-presets/);
  assert.match(guide, /design-system\.md/);
  assert.match(skill, /不静默选择/);
  assert.match(skill, /预置源文件保持不变/);
  assert.match(template, /^---\ntitle: /);
  assert.match(template, /version: 0\.1\.0/);
  for (const term of ["视觉方向", "组件规则", "动效规范", "界面文案", "国际化", "可访问性"]) {
    assert.ok(template.includes(term), `missing preset section: ${term}`);
  }
});

test("Token example is valid JSON with semantic aliases", () => {
  const tokens = JSON.parse(read("tokens.json"));
  assert.equal(tokens.color.action.primary.$value, "{color.brand.primary}");
  assert.equal(tokens.space["1"].$type, undefined);
  assert.equal(tokens.space.$type, "dimension");
  assert.equal(tokens.motion.easing.$type, "cubicBezier");
  assert.equal(tokens.motion.easing.standard.$value.length, 4);
  assert.equal(tokens.motion.duration.normal.$value.value, 200);
  assert.match(tokens.$description, /2025\.10/);
});
