import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import test from "node:test";

const source = fileURLToPath(new URL("../", import.meta.url));
const installer = join(source, "harness/dist/install.mjs");
const gateFile = ".fxcode/gate.mjs";

function tempProject(context, git = false) {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "23-agents-test-")));
    context.after(() => rmSync(root, { recursive: true, force: true }));
    if (git) execute(root, "git", ["init", "-q"]);
    return root;
}

function execute(root, command, args, { expected = 0, input, env } = {}) {
    const childEnv = { ...process.env, ...(env ?? {}) };
    // A subprocess starts its own test runner instead of joining this runner.
    delete childEnv.NODE_TEST_CONTEXT;
    const result = spawnSync(command, args, { cwd: root, encoding: "utf8", input, timeout: 20_000, env: childEnv });
    assert.ifError(result.error);
    if (expected === "failure") {
        assert.notEqual(result.status, 0, result.stdout + result.stderr);
    } else {
        assert.equal(result.status, expected, result.stdout + result.stderr);
    }
    return result;
}

function node(root, script, args = [], options) {
    return execute(root, process.execPath, [script, ...args], options);
}

function gate(root, args, options) {
    return node(root, gateFile, args, options);
}

function write(root, name, content) {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
}

function writeJson(root, name, content) {
    write(root, name, JSON.stringify(content));
}

function readJson(root, name) {
    return JSON.parse(readFileSync(join(root, name), "utf8"));
}

function initTask(root, customize = () => {}) {
    node(root, installer, [root, "--agent", "codex"]);
    const config = readJson(root, ".fxcode/task.example.json");
    customize(config);
    writeJson(root, ".fxcode/task.json", config);
    for (const [stage, artifacts] of Object.entries(config.artifacts)) {
        const signoff = ["p5", "p8"].includes(stage);
        for (const path of artifacts.slice(signoff ? 1 : 0)) {
            write(root, path, path.endsWith("review-design.md") ? "Example phase artifact\n待裁决：1\n" : "Example phase artifact\n");
        }
    }
    return config;
}

function reviewDesign(root) {
    for (const stage of ["p1", "p2", "p3", "p4", "p4a"]) gate(root, ["check", stage]);
    gate(root, ["attest", "p5", "--by", "approver"]);
}

function testTotal(root, ac, module, action) {
    write(root, `test_${module}.mjs`, `
import test from "node:test";
import assert from "node:assert/strict";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname} from "node:path";
import { total } from "./${module}.mjs";
test("${ac}", (context) => {
  let outcome = "fail";
  try {
    ${action}
    outcome = "pass";
  } finally {
    const scenarios = JSON.parse(process.env.HARNESS_SCENARIOS || "[]");
    for (const scenario of scenarios.filter((item) => item.cases.includes("${ac}"))) {
      if (process.env.OMIT_SCENARIO_REPORT) continue;
      mkdirSync(dirname(scenario.report), {recursive: true});
      const html = process.env.COPY_BLANK_TEMPLATE ? readFileSync(".fxcode/templates/scenario-report.html") :
        "<html><body>" + scenario.id + " ${ac}: " + outcome + "</body></html>";
      writeFileSync(scenario.report, html);
    }
  }
});
`);
}

test("AC-007 / AC-008. Preview does not write and a plain directory can install", (context) => {
    const root = tempProject(context);
    writeJson(root, "package.json", { dependencies: { next: "1", pg: "1" } });
    writeJson(root, "tsconfig.json", {});
    write(root, "pom.xml", "<project><parent><artifactId>spring-boot-starter-parent</artifactId></parent></project>");
    write(root, "pyproject.toml", '[project]\nname = "example"\ndependencies = ["fastapi"]\n');
    const preview = node(root, installer, [root, "--agent", "codex", "--check"]);
    assert.equal(existsSync(join(root, ".fxcode")), false);
    assert.equal(JSON.parse(preview.stdout).selfcheck, "not-run");
    const output = preview.stdout + preview.stderr;
    for (const marker of [/node/i, /typescript|\bts\b/i, /next/i, /java/i, /spring/i, /python/i, /fastapi/i, /postgres|\bpg\b/i, /codex/i]) {
        assert.match(output, marker);
    }
    const installed = execute(root, "sh", [join(source, "install.sh"), ".", "--agent", "codex"]);
    assert.equal(JSON.parse(installed.stdout).selfcheck, "passed");
    node(root, installer, [root, "--agent", "codex"]);
    assert.equal(existsSync(join(root, ".git")), false);
    for (const path of [".fxcode/START.md", ".fxcode/CONTRACT.md", gateFile,
        ".fxcode/test-reporter.mjs", ".fxcode/install.json",
        ".fxcode/team-terminal.mjs",
        ".fxcode/templates/test-config/java.md", ".fxcode/templates/test-config/python.md",
        ".fxcode/templates/test-config/node.md", ".fxcode/templates/scenario-report.html", ".codex/hooks.json"]) {
        assert.equal(existsSync(join(root, path)), true, path);
    }
    assert.equal(existsSync(join(root, ".fxcode/roles")), false);
    gate(root, ["selfcheck"]);
    const hooks = readJson(root, ".codex/hooks.json");
    const start = hooks.hooks.SessionStart[0].hooks[0].command;
    const launched = execute(root, "sh", ["-c", start], {
        input: JSON.stringify({ cwd: root, hook_event_name: "SessionStart", source: "startup" }),
    });
    assert.match(launched.stdout, /START\.md/);
});

test("AC-009. Config conflict preserves existing files before writing", (context) => {
    const root = tempProject(context);
    write(root, ".codex/hooks.json", "{}\n");
    const result = node(root, installer, [root, "--agent", "codex"], { expected: "failure" });
    assert.match(result.stdout + result.stderr, /\.codex\/hooks\.json/);
    assert.equal(readFileSync(join(root, ".codex/hooks.json"), "utf8"), "{}\n");
    assert.equal(existsSync(join(root, gateFile)), false);
});

test("AC-010. Explicit Git hook installs and keeps an existing incompatible hook", (context) => {
    const root = tempProject(context, true);
    const hook = ".git/hooks/pre-commit";
    const previous = "#!/bin/sh\nexit 0\n";
    write(root, hook, previous);
    const conflict = node(root, installer, [root, "--git-hook"], { expected: "failure" });
    assert.match(conflict.stdout + conflict.stderr, /pre-commit/);
    assert.equal(readFileSync(join(root, hook), "utf8"), previous);
    assert.equal(existsSync(join(root, gateFile)), false);

    const clean = tempProject(context, true);
    node(clean, installer, [clean, "--git-hook"]);
    execute(clean, "git", ["hook", "run", "pre-commit"]);
    const {observed} = JSON.parse(gate(clean, ["hooks"]).stdout);
    assert.match(observed.git["pre-commit"], /^\d{4}-\d{2}-\d{2}T/);
});

test("AC-008 / AC-010. Unknown project stack and Git remain optional", (context) => {
    const root = tempProject(context);
    const report = JSON.parse(node(root, installer, [root, "--git-hook"]).stdout);
    assert.deepEqual(report.project.languages, []);
    assert.deepEqual(report.project.frameworks, []);
    assert.deepEqual(report.project.databases, []);
    assert.equal(existsSync(join(root, ".git")), false);
    assert.equal(existsSync(join(root, ".fxcode", "gate.mjs")), true);
    assert.equal(existsSync(join(root, ".codex", "hooks.json")), false);
    assert.ok(report.hints.length);
});

test("AC-010. Claude Code registers a project hook that points to .fxcode", (context) => {
    const root = tempProject(context);
    const report = JSON.parse(node(root, installer, [root, "--agent", "claude-code"]).stdout);
    const handler = readJson(root, ".claude/settings.json").hooks.SessionStart[0].hooks[0];
    assert.equal(report.hooks.agent.triggerVerified, false);
    // 与其他宿主同一套启动器：单条 shell 命令，向上查找 gate.mjs。
    assert.equal(handler.type, "command");
    assert.equal(typeof handler.command, "string");
    assert.equal(handler.args, undefined);
    assert.match(execute(root, "sh", ["-c", handler.command]).stdout, /\.fxcode\/START\.md/);
    // 技能软连接按固定清单装齐，与宿主选择无关（.codex/skills 仍会出现）。
    const link = lstatSync(join(root, ".codex/skills/fx-team"));
    if (process.platform === "win32") assert.equal(link.isFile(), true);
    else assert.equal(link.isSymbolicLink(), true);
});

test("F-002 AC-001 / AC-004. Common hosts register project-local hooks without replacing user files", (context) => {
    const registrations = [
        ["cursor", ".cursor/hooks.json", "preToolUse"],
        ["gemini", ".gemini/settings.json", "BeforeTool"],
        ["copilot", ".github/hooks/fxcode.json", "preToolUse"],
        ["grok", ".grok/hooks/fxcode.json", "PreToolUse"],
        ["opencode", ".opencode/plugins/fxcode/package.json"],
    ];
    for (const [host, path, event] of registrations) {
        const project = tempProject(context);
        const args = [project, "--agent", host];
        const original = "{\"existing\":true}\n";
        write(project, path, original);
        const conflict = JSON.parse(node(project, installer, args, { expected: 1 }).stdout);
        assert.ok(conflict.conflicts.includes(path), host);
        assert.equal(readFileSync(join(project, path), "utf8"), original, host);
        assert.equal(existsSync(join(project, gateFile)), false, host);

        const fresh = tempProject(context);
        const selected = [fresh, "--agent", host];
        const installed = JSON.parse(node(fresh, installer, selected).stdout);
        assert.equal(installed.hooks.agent.state, "configured", host);
        assert.equal(installed.hooks.agent.triggerVerified, false, host);
        if (event) assert.ok(readJson(fresh, path).hooks[event].length, host);
        else {
            assert.equal(existsSync(join(fresh, ".opencode/plugins/fxcode/index.js")), true);
            assert.equal(existsSync(join(fresh, ".fxcode/opencode-plugin.mjs")), true);
        }
        assert.deepEqual(JSON.parse(node(fresh, installer, selected).stdout).files.created, [], host);
    }
});

test("F-002 AC-006. Each host gets an entry file that points to the installed contract", (context) => {
    const entries = {
        codex: "AGENTS.md",
        "claude-code": "CLAUDE.md",
        cursor: ".cursor/rules/fxcode.mdc",
        gemini: "GEMINI.md",
        copilot: ".github/copilot-instructions.md",
        opencode: "AGENTS.md",
        grok: "AGENTS.md",
    };
    for (const [host, path] of Object.entries(entries)) {
        const fresh = tempProject(context);
        const report = JSON.parse(node(fresh, installer, [fresh, "--agent", host]).stdout);
        const text = readFileSync(join(fresh, path), "utf8");
        assert.match(text, /\.fxcode\/START\.md/, host);
        assert.match(text, /\.fxcode\/CONTRACT\.md/, host);
        assert.ok(report.files.created.includes(path), host);
        assert.deepEqual(JSON.parse(node(fresh, installer, [fresh, "--agent", host]).stdout).files.created, [], host);

        // A project's own entry file is never replaced and never blocks the install.
        const owned = tempProject(context);
        const original = "# Project rules\n";
        write(owned, path, original);
        const kept = JSON.parse(node(owned, installer, [owned, "--agent", host]).stdout);
        assert.equal(readFileSync(join(owned, path), "utf8"), original, host);
        assert.equal(existsSync(join(owned, gateFile)), true, host);
        assert.deepEqual(kept.conflicts, [], host);
        assert.ok(kept.hints.some((hint) => hint.includes(path)), host);
    }
    const none = tempProject(context);
    node(none, installer, [none, "--agent", "none"]);
    assert.equal(existsSync(join(none, "AGENTS.md")), false);
});

test("F-002 AC-002. Host payloads agree on pre-write TDD enforcement", (context) => {
    const root = tempProject(context);
    initTask(root);
    write(root, "example.mjs", "export const total = () => 0;\n");
    testTotal(root, "AC-001", "example", "assert.equal(total(), 1);");
    reviewDesign(root);
    const patch = "*** Begin Patch\n*** Update File: example.mjs\n@@\n*** End Patch";
    const cases = [
        ["codex", {tool_name: "apply_patch", tool_input: {command: patch}}, /"deny"/],
        ["claude-code", {tool_name: "Write", tool_input: {file_path: "example.mjs"}}, /"deny"/],
        ["cursor", {tool_name: "Write", tool_input: {file_path: "example.mjs"}}, /"permission":"deny"/],
        ["gemini", {tool_name: "write_file", tool_input: {file_path: "example.mjs"}}, /"decision":"deny"/],
        ["copilot", {toolName: "edit", toolArgs: {path: "example.mjs"}}, /"permissionDecision":"deny"/],
        ["grok", {toolName: "apply_patch", toolInput: {patch}}, /"decision":"deny"/],
        ["opencode", {tool: "edit", args: {filePath: "example.mjs"}}, /"deny":true/],
    ];
    assert.deepEqual(JSON.parse(gate(root, ["hooks"]).stdout).observed, {});
    for (const [host, payload, denial] of cases) {
        assert.match(gate(root, ["hook", "before", "--host", host],
            { input: JSON.stringify({ ...payload, cwd: root }) }).stdout, denial, host);
    }
    gate(root, ["red", "AC-001"]);
    for (const [host, payload, denial] of cases) {
        assert.doesNotMatch(gate(root, ["hook", "before", "--host", host],
            { input: JSON.stringify({ ...payload, cwd: root }) }).stdout, denial, host);
    }
    const status = JSON.parse(gate(root, ["hooks"]).stdout);
    for (const [host] of cases) assert.match(status.observed[host].before, /^\d{4}-\d{2}-\d{2}T/);
});

test("F-002 AC-002 / AC-003. Installed OpenCode V2 plugin checks actual callbacks", async (context) => {
    const root = tempProject(context);
    initTask(root);
    node(root, installer, [root, "--agent", "opencode"]);
    write(root, "example.mjs", "export const total = () => 0;\n");
    testTotal(root, "AC-001", "example", "assert.equal(total(), 1);");
    reviewDesign(root);
    const entry = join(root, ".opencode/plugins/fxcode/index.js");
    const {default: plugin} = await import(pathToFileURL(entry).href);
    const callbacks = new Map();
    await plugin.setup({
        location: {directory: root},
        tool: {async hook(name, callback) { callbacks.set(name, callback); }},
    });
    const before = callbacks.get("execute.before");
    assert.equal(typeof before, "function");
    const edit = {tool: "edit", input: {filePath: join(root, "example.mjs")}};
    assert.throws(() => before(edit), /红测试证据/);
    gate(root, ["red", "AC-001"]);
    assert.doesNotThrow(() => before(edit));
    assert.ok(JSON.parse(gate(root, ["hooks"]).stdout).observed.opencode.before);
});

test("窗格结构改动硬闸：Bash 改窗命令按宿主格式 deny，只读、组队与派工命令放行", (context) => {
    const root = tempProject(context);
    initTask(root);
    const denial = /"permissionDecision":"deny"/;
    const denyCases = [
        {tool_name: "Bash", tool_input: {command: "tmux split-window -t @0"}},
        {tool_name: "Bash", tool_input: {command: "tmux new-session -d -s x"}},
        {tool_name: "Bash", tool_input: {command: "tmux kill-pane -t pi-1"}},
        {tool_name: "Bash", tool_input: {command: "rex split --vertical"}},
        {tool_name: "Bash", tool_input: {command: "rex block launch -s s1"}},
    ];
    for (const payload of denyCases) {
        const output = gate(root, ["hook", "before", "--host", "claude-code"],
            { input: JSON.stringify({...payload, cwd: root}) }).stdout;
        assert.match(output, denial, JSON.stringify(payload));
        assert.match(output, /team-terminal\.mjs start/, JSON.stringify(payload));
    }
    const passCases = [
        {tool_name: "Bash", tool_input: {command: "tmux capture-pane -t pi-1 -p"}},
        {tool_name: "Bash", tool_input: {command: "tmux display-message -p -t $TMUX_PANE '#{window_id}'"}},
        {tool_name: "Bash", tool_input: {command: "node .fxcode/team-terminal.mjs start --member 成员-001 --agent codex"}},
        {tool_name: "Bash", tool_input: {command: "node .fxcode/team-terminal.mjs dispatch --feature F-001 --stage p6 --role 后端开发 --member 成员-001 --card .fxcode/cards/task.md"}},
        {tool_name: "Write", tool_input: {file_path: "example.mjs", content: "x"}},
    ];
    for (const payload of passCases) {
        const output = gate(root, ["hook", "before", "--host", "claude-code"],
            { input: JSON.stringify({...payload, cwd: root}) }).stdout;
        // Write 走编辑闸（可能另有 TDD deny），此处只断言不触发窗格拦截。
        assert.doesNotMatch(output, /team-terminal\.mjs start/, JSON.stringify(payload));
    }
    // claude-code 注册了 Write|Edit、Bash 和 apply_patch 三个 PreToolUse matcher。
    const cc = tempProject(context);
    node(cc, installer, [cc, "--agent", "claude-code"]);
    const settings = readJson(cc, ".claude/settings.json").hooks.PreToolUse;
    assert.deepEqual(settings.map((entry) => entry.matcher).sort(), ["Bash", "Write|Edit", "apply_patch"]);
});

test("窗格硬闸覆盖每个宿主的 shell 工具，并还原引号与分隔符", (context) => {
    const root = tempProject(context);
    initTask(root);
    const cases = [
        ["claude-code", {tool_name: "Bash", tool_input: {command: "tmux split-window -v"}}],
        ["cursor", {tool_name: "Shell", tool_input: {command: "tmux split-window -v"}}],
        ["gemini", {tool_name: "run_shell_command", tool_input: {command: "tmux split-window -v"}}],
        ["copilot", {tool_name: "bash", tool_input: {command: "tmux split-window -v"}}],
        ["grok", {tool_name: "run_terminal_command", tool_input: {command: "tmux split-window -v"}}],
        ["claude-code", {tool_name: "Bash", tool_input: {command: "tmux 'split-window' -v"}}],
        ["claude-code", {tool_name: "Bash", tool_input: {command: "echo ok && tmux split-window -v"}}],
        ["claude-code", {tool_name: "Bash", tool_input: {command: "sh -c \"tmux split-window -v\""}}],
        ["claude-code", {tool_name: "Bash", tool_input: {command: "tmux $'split-window' -v"}}],
        // 行尾反斜线续行：shell 拼回一个命令词，仍要拦。
        ["claude-code", {tool_name: "Bash", tool_input: {command: "tmux spl\\\nit-window -v"}}],
    ];
    for (const [host, payload] of cases) {
        const output = gate(root, ["hook", "before", "--host", host],
            { input: JSON.stringify({...payload, cwd: root}) }).stdout;
        assert.match(output, /team-terminal\.mjs start/, `${host} ${payload.tool_input.command}`);
    }
    const allowed = [
        ["gemini", {tool_name: "run_shell_command", tool_input: {command: "tmux capture-pane -p"}}],
        ["copilot", {tool_name: "bash", tool_input: {command: "node .fxcode/team-terminal.mjs start --member 成员-001"}}],
        ["grok", {tool_name: "run_terminal_command", tool_input: {command: "git status --short"}}],
    ];
    for (const [host, payload] of allowed) {
        const output = gate(root, ["hook", "before", "--host", host],
            { input: JSON.stringify({...payload, cwd: root}) }).stdout;
        assert.doesNotMatch(output, /team-terminal\.mjs start/, `${host} ${payload.tool_input.command}`);
    }
});

test("无法解析的补丁记录告警并放行，不误杀所有补丁", (context) => {
    const root = tempProject(context);
    initTask(root);
    write(root, "example.mjs", "export const total = () => 0;\n");
    const result = gate(root, ["hook", "before", "--host", "codex"],
        { input: JSON.stringify({cwd: root, tool_name: "apply_patch", tool_input: {command: "not a patch"}}) });
    assert.equal(result.stdout.trim(), "");
    assert.match(result.stderr, /补丁解析未完成/);
});

test("每个宿主都收到开始与停止阶段的建议", (context) => {
    const root = tempProject(context);
    initTask(root);
    for (const host of ["codex", "claude-code", "cursor", "gemini", "copilot", "opencode", "grok"]) {
        const start = gate(root, ["hook", "start", "--host", host], { input: "{}" }).stdout.trim();
        assert.ok(start.length > 0, `${host} start`);
        const stop = gate(root, ["hook", "stop", "--host", host], { input: "{}" }).stdout.trim();
        assert.ok(stop.length > 0, `${host} stop`);
        JSON.parse(start);
        JSON.parse(stop);
    }
});

test("P6 单元证据：无团队派工日志也放行，缺单元证据仍阻断", (context) => {
    const root = tempProject(context);
    initTask(root);
    write(root, "example.mjs", "export const total = () => 0;\n");
    testTotal(root, "AC-001", "example", "assert.equal(total(), 1);");
    gate(root, ["red", "AC-001"], { expected: "failure" });
    reviewDesign(root);
    // 看板日志已废除：P6 不再核对 channel/dispatch 事件，team-terminal 标签即成员事实。
    gate(root, ["red", "AC-001"]);
    write(root, "example.mjs", "export const total = () => 1;\n");
    gate(root, ["green", "AC-001"]);
    // P6 合并了原 P7：缺单元证据时不放行。
    assert.match(gate(root, ["check", "p6"], { expected: "failure" }).stderr, /缺少单元测试证据/);
    gate(root, ["unit"]);
    gate(root, ["check", "p6"]);
});

test("AC-002 / AC-003 / AC-005 / AC-006. Stage chain, TDD freeze and stale review", (context) => {
    const root = tempProject(context);
    const config = initTask(root);
    write(root, "example.mjs", "export const total = () => 0;\n");
    testTotal(root, "AC-001", "example", "assert.equal(total(), 1);");
    gate(root, ["red", "AC-001"], { expected: "failure" });
    reviewDesign(root);
    gate(root, ["check", "p6"], { expected: "failure" });

    const patch = {
        cwd: root, tool_name: "apply_patch",
        tool_input: { command: "*** Begin Patch\n*** Update File: example.mjs\n@@\n*** End Patch" },
    };
    const options = { input: JSON.stringify(patch) };
    assert.match(gate(root, ["hook", "before"], options).stdout, /"deny"/);
    gate(root, ["red", "AC-001"]);
    assert.equal(gate(root, ["hook", "before"], options).stdout, "");
    assert.match(gate(root, ["hook", "after"], options).stdout, /绿测试/);
    write(root, "example.mjs", "export const total = () => 1;\n");
    testTotal(root, "AC-001", "example", "assert.equal(total(), 1); ");
    gate(root, ["green", "AC-001"], { expected: "failure" });
    testTotal(root, "AC-001", "example", "assert.equal(total(), 1);");
    gate(root, ["green", "AC-001"]);

    assert.match(gate(root, ["check", "p6"], { expected: "failure" }).stderr, /缺少单元测试证据/);
    gate(root, ["unit"]);
    gate(root, ["check", "p6"]);
    assert.match(gate(root, ["attest", "p7", "--by", "approver"], { expected: "failure" }).stderr, /命令无效/);
    const scenarioReport = config.checks.p7.scenarios[0].report;
    gate(root, ["check", "p7"]);
    assert.match(readFileSync(join(root, scenarioReport), "utf8"), /SC-001 AC-001: pass/);
    assert.match(gate(root, ["check", "p7"], {expected: "failure", env: {OMIT_SCENARIO_REPORT: "1"}}).stderr, /本次测试未生成场景报告/);
    gate(root, ["verify", "p7"], {expected: "failure"});
    assert.match(gate(root, ["check", "p7"], {expected: "failure", env: {COPY_BLANK_TEMPLATE: "1"}}).stderr, /模板占位符/);
    gate(root, ["check", "p7"]);
    write(root, scenarioReport, "<html><body>Changed report</body></html>");
    gate(root, ["verify", "p7"], {expected: "failure"});
    gate(root, ["check", "p7"]);
    gate(root, ["attest", "p8", "--by", "owner"]);
    gate(root, ["check", "p8"]);
    gate(root, ["verify", "p8"]);
    assert.match(gate(root, ["hook", "stop"]).stdout, /P8/);

    const paths = ["p1", "p8"].map((stage) => join(root, ".fxcode", "evidence", stage, config.feature, "stage.json"));
    const originals = paths.map((path) => readFileSync(path));
    const fortyDaysAgo = new Date(Date.now() - 40 * 86_400_000);
    for (const path of paths) utimesSync(path, fortyDaysAgo, fortyDaysAgo);
    const recent = join(root, ".fxcode", "evidence", "p2", config.feature, "stage.json");
    const task = ".fxcode/task.json";
    writeJson(root, task, {...config, feature: "F-002-current"});
    assert.match(gate(root, ["archive"]).stdout, /压缩 0 个文件/);
    writeJson(root, ".fxcode/archive.json", {afterDays: 30});
    writeJson(root, task, config);
    assert.match(gate(root, ["archive"]).stdout, /压缩 0 个文件/);
    gate(root, ["verify", "p8"]);
    writeJson(root, task, {...config, feature: "F-002-current"});
    assert.match(gate(root, ["hook", "start"], {input: "{}"}).stdout, /SessionStart/);
    for (const path of paths) assert.equal(existsSync(path), false);
    assert.equal(existsSync(recent), true);
    assert.match(gate(root, ["archive"]).stdout, /压缩 0 个文件/);
    for (const [index, path] of paths.entries()) {
        const restored = gunzipSync(readFileSync(`${path}.gz`));
        assert.deepEqual(restored, originals[index]);
        writeFileSync(path, restored, {flag: "wx"});
    }
    writeJson(root, task, config);
    gate(root, ["verify", "p8"]);

    write(root, config.artifacts.p2[0], "Specification changed\n");
    gate(root, ["verify", "p8"], { expected: "failure" });
    for (const stage of ["p2", "p3", "p4", "p4a"]) gate(root, ["check", stage]);
    // spec 变更后：旧 p5 证据绑定旧 p4a 摘要，verify 失效；重新 attest 确认当前状态后恢复。
    gate(root, ["verify", "p5"], { expected: "failure" });
    gate(root, ["attest", "p5", "--by", "approver"]);
    gate(root, ["verify", "p5"]);
});

test("P5 needs human confirmation only when the report lists pending decisions", (context) => {
    const root = tempProject(context);
    const config = initTask(root);
    const [confirmation, report] = config.artifacts.p5;
    for (const stage of ["p1", "p2", "p3", "p4", "p4a"]) gate(root, ["check", stage]);

    write(root, report, "Example phase artifact\n");
    assert.match(gate(root, ["check", "p5"], { expected: "failure" }).stderr, /check p5 已移除/);
    write(root, report, "待裁决：0\n待裁决：1\n");
    assert.match(gate(root, ["check", "p5"], { expected: "failure" }).stderr, /check p5 已移除/);

    // 无「待裁决：N」行时 attest 失败：确认人须对着列明争议点的报告确认。
    write(root, report, "Example phase artifact\n");
    gate(root, ["attest", "p5", "--by", "approver"], { expected: "failure" });

    // 待裁决为 0：无需确认，verify 直接通过；确认文件不存在。
    write(root, report, "Example phase artifact\n待裁决：0\n");
    gate(root, ["verify", "p5"]);
    assert.equal(existsSync(join(root, confirmation)), false);
    // 待裁决 > 0：必须 attest；attest 同步落 p5 放行证据。
    // 待裁决 > 0：必须 attest；attest 同步落 p5 放行证据。
    write(root, report, "Example phase artifact\n待裁决：1\n");
    gate(root, ["verify", "p5"], { expected: "failure" });
    gate(root, ["check", "p5"], { expected: "failure" });
    gate(root, ["attest", "p5", "--by", "approver"]);
    gate(root, ["verify", "p5"]);
});

test("A ten-stage task.json fails with a migration message", (context) => {
    const root = tempProject(context);
    const config = initTask(root);
    writeJson(root, ".fxcode/task.json", {
        ...config,
        artifacts: { ...config.artifacts, p9: config.artifacts.p7, p10: config.artifacts.p8 },
        checks: { p8: config.checks.p7, p9: config.checks.p7 },
    });
    assert.match(gate(root, ["check", "p1"], { expected: "failure" }).stderr, /十阶段格式/);
    assert.match(gate(root, ["status"]).stdout, /十阶段格式/);
});

test("A legacy roles.reviewer fails with a rename message", (context) => {
    const root = tempProject(context);
    const config = initTask(root);
    writeJson(root, ".fxcode/task.json", { ...config, roles: { ...config.roles, reviewer: "cr-001" } });
    assert.match(gate(root, ["check", "p1"], { expected: "failure" }).stderr, /roles\.approver/);
    assert.match(gate(root, ["status"]).stdout, /roles\.approver/);
});

test("AC-004. Skip, error and success do not count as red", (context) => {
    const root = tempProject(context);
    initTask(root);
    reviewDesign(root);
    write(root, "example.mjs", "export const total = () => 0;\n");
    for (const action of ["context.skip();", "throw new Error();", "assert.equal(total(), 0);"]) {
        testTotal(root, "AC-001", "example", action);
        const result = gate(root, ["red", "AC-001"], { expected: "failure" });
        assert.match(result.stderr, /预期断言失败/);
    }
    assert.equal(existsSync(join(root, ".fxcode/evidence/p6/F-001-example/AC-001-red.json")), false);
});

test("AC-004. Each AC can progress independently and needs P7 coverage", (context) => {
    const root = tempProject(context);
    initTask(root, (config) => {
        config.acceptance["AC-002"] = {
            source: ["second.mjs"], tests: ["test_second.mjs"], case: "AC-002",
            command: ["node", "--test", "--test-reporter=./.fxcode/test-reporter.mjs", "test_second.mjs"],
        };
    });
    reviewDesign(root);
    for (const [ac, module] of [["AC-001", "example"], ["AC-002", "second"]]) {
        write(root, `${module}.mjs`, "export const total = () => 0;\n");
        testTotal(root, ac, module, "assert.equal(total(), 1);");
        gate(root, ["red", ac]);
        write(root, `${module}.mjs`, "export const total = () => 1;\n");
        gate(root, ["green", ac]);
    }
    gate(root, ["unit"]);
    gate(root, ["check", "p6"]);
    assert.match(gate(root, ["check", "p7"], { expected: "failure" }).stderr, /AC/);
});

async function centerServer(context) {
    const root = tempProject(context);
    const capture = join(root, "received.json");
    const script = join(root, "server.mjs");
    const sourceCode = [
        'import { createServer } from "node:http";',
        'import { appendFileSync } from "node:fs";',
        'const capture = ' + JSON.stringify(capture) + ';',
        'const server = createServer((req, res) => {',
        '  let body = "";',
        '  req.setEncoding("utf8");',
        '  req.on("data", (chunk) => { body += chunk; });',
        '  req.on("end", () => {',
        '    appendFileSync(capture, JSON.stringify({headers: req.headers, events: JSON.parse(body)}) + String.fromCharCode(10));',
        '    res.writeHead(200, {"content-type": "application/json", "connection": "close"});',
        '    res.end("{}");',
        '  });',
        '});',
        'server.keepAliveTimeout = 0;',
        'server.listen(0, "127.0.0.1", () => console.log(server.address().port));',
    ].join("\n");
    writeFileSync(script, sourceCode);
    const child = spawn(process.execPath, [script], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    let errors = "";
    child.stderr.on("data", (chunk) => { errors += chunk; });
    const port = await new Promise((resolve, reject) => {
        let buffer = "";
        child.stdout.on("data", (chunk) => {
            buffer += chunk;
            const match = buffer.match(/(\d+)/);
            if (match) resolve(Number(match[1]));
        });
        child.on("error", reject);
        child.on("exit", (code) => reject(new Error(`server exited ${code}: ${errors}`)));
    });
    context.after(() => child.kill());
    return {
        clear() { writeFileSync(capture, ""); },
        records() {
            if (!existsSync(capture)) return [];
            return readFileSync(capture, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
        },
        errors: () => errors,
        endpoint: `http://127.0.0.1:${port}/api/v1/events`,
    };
}

function receivedEvents(center) {
    return center.records().flatMap((item) => item.events);
}

// 事件由子进程异步上报：短轮询等待，超时后由调用方在断言消息里带上诊断信息。
async function receivedEventually(center, predicate, timeout = 2000) {
    const deadline = Date.now() + timeout;
    let events = receivedEvents(center);
    while (!predicate(events) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        events = receivedEvents(center);
    }
    return events;
}

function centerDiagnostics(root, center, run) {
    const queue = join(root, ".fxcode/evidence/telemetry/queue.jsonl");
    return JSON.stringify({
        events: receivedEvents(center).map((event) => event.type ?? event.id),
        queue: existsSync(queue) ? readFileSync(queue, "utf8").trim().split("\n").filter(Boolean).length : "missing",
        exit: run?.status,
        stderr: run?.stderr?.slice(0, 2000),
        serverErrors: center.errors(),
    });
}

test("F-006 upgrade. Preview writes nothing; upgrade aligns spec files, backfills missing ones and keeps user data", (context) => {
    const root = tempProject(context, true);
    node(root, installer, [root, "--agent", "codex"]);
    write(root, ".fxcode/task.json", JSON.stringify({ feature: "F-900-kept" }));
    write(root, ".fxcode/evidence/p1/note.txt", "kept\n");
    // 漂移一个规范文件，删掉一个新版本文件。
    write(root, ".fxcode/START.md", readFileSync(join(root, ".fxcode/START.md"), "utf8") + "\n<!-- drift -->\n");
    rmSync(join(root, ".fxcode/intake.md"));
    // 旧版本安装的已退役文件。
    write(root, ".fxcode/roles/code-reviewer.md", "# old\n");
    write(root, ".fxcode/templates/intake/card-intake-de.md", "# old\n");
    write(root, ".fxcode/roles/acceptance-tester.md", "# old\n");
    write(root, ".fxcode/team.md", "# team\n");

    const preview = JSON.parse(node(root, installer, [root, "--agent", "codex", "--upgrade", "--check"]).stdout);
    assert.equal(preview.mode, "upgrade-check");
    assert.ok(preview.files.planned.includes(".fxcode/START.md"));
    assert.ok(preview.files.missing.includes(".fxcode/intake.md"));
    assert.equal(existsSync(join(root, ".fxcode/intake.md")), false);
    assert.equal(readFileSync(join(root, ".fxcode/START.md"), "utf8").includes("drift"), true);
    assert.deepEqual(preview.files.retired, [".fxcode/roles/code-reviewer.md", ".fxcode/roles/acceptance-tester.md", ".fxcode/templates/intake/card-intake-de.md", ".fxcode/team.md"]);
    assert.equal(existsSync(join(root, ".fxcode/roles/code-reviewer.md")), true);

    const report = JSON.parse(node(root, installer, [root, "--agent", "codex", "--upgrade"]).stdout);
    assert.equal(report.mode, "upgrade");
    assert.equal(report.selfcheck, "passed");
    assert.deepEqual(report.files.updated, [".fxcode/START.md"]);
    assert.ok(report.files.missing.includes(".fxcode/intake.md"));
    assert.equal(existsSync(join(root, ".fxcode/intake.md")), true);
    assert.equal(readFileSync(join(root, ".fxcode/START.md"), "utf8").includes("drift"), false);
    assert.deepEqual(report.files.retired, preview.files.retired);
    assert.equal(existsSync(join(root, ".fxcode/roles/code-reviewer.md")), false);
    assert.equal(existsSync(join(root, ".fxcode/templates/intake/card-intake-de.md")), false);
    assert.equal(existsSync(join(root, ".fxcode/roles/acceptance-tester.md")), false);
    assert.equal(existsSync(join(root, ".fxcode/team.md")), false);
    // 项目数据与证据保持原样。
    assert.equal(readJson(root, ".fxcode/task.json").feature, "F-900-kept");
    assert.equal(readFileSync(join(root, ".fxcode/evidence/p1/note.txt"), "utf8"), "kept\n");
});

test("Upgrade reports stale entry files instead of skipping silently", (context) => {
    const root = tempProject(context, true);
    node(root, installer, [root, "--agent", "codex"]);
    // 入口文件被项目改写后，升级不覆盖，但报告必须点名并给出提示。
    write(root, "AGENTS.md", "# 项目自有规则\n");

    const preview = JSON.parse(node(root, installer, [root, "--agent", "codex", "--upgrade", "--check"]).stdout);
    assert.deepEqual(preview.files.entryStale, ["AGENTS.md"]);
    assert.ok(preview.hints.some((line) => line.includes("AGENTS.md") && line.includes("harness/entry.md")));
    assert.ok(preview.hints.some((line) => line.includes("rules.md")));

    const report = JSON.parse(node(root, installer, [root, "--agent", "codex", "--upgrade"]).stdout);
    assert.deepEqual(report.files.entryStale, ["AGENTS.md"]);
    assert.ok(report.hints.some((line) => line.includes("AGENTS.md")));
    assert.equal(readFileSync(join(root, "AGENTS.md"), "utf8"), "# 项目自有规则\n");

    // 入口文件与模板一致时不提示。
    node(root, installer, [root, "--agent", "codex"]);
    write(root, ".fxcode/task.json", JSON.stringify({ feature: "DEMO" }));
    write(root, "AGENTS.md", readFileSync(join(source, "harness/entry.md")));
    const clean = JSON.parse(node(root, installer, [root, "--agent", "codex", "--upgrade"]).stdout);
    assert.deepEqual(clean.files.entryStale, []);
    assert.equal(clean.hints.some((line) => line.includes("entryStale") || line.includes("入口文件")), false);
});

test("Installer ships fx-write-style skill and entry file points to it", (context) => {
    const root = tempProject(context, true);
    const report = JSON.parse(node(root, installer, [root, "--agent", "codex"]).stdout);
    for (const name of [".fxcode/skills/fx-write-style/SKILL.md", ".fxcode/skills/fx-write-style/examples.md"]) {
        assert.ok(report.files.created.includes(name), name);
        assert.equal(existsSync(join(root, name)), true);
    }
    assert.match(readFileSync(join(root, "AGENTS.md"), "utf8"), /\.fxcode\/rules\.md/);
    assert.equal(existsSync(join(root, ".fxcode/rules.md")), true);
    assert.match(readFileSync(join(root, ".fxcode/rules.md"), "utf8"), /fx-write-style/);

    // 升级把技能与规则文件覆盖到新内容；入口文件保留项目改动，但报告提示合并。
    write(root, ".fxcode/skills/fx-write-style/SKILL.md", "# 旧版规范\n");
    write(root, ".fxcode/rules.md", "# 旧版规则\n");
    const upgrade = JSON.parse(node(root, installer, [root, "--agent", "codex", "--upgrade"]).stdout);
    assert.ok(upgrade.files.updated.includes(".fxcode/skills/fx-write-style/SKILL.md"));
    assert.ok(upgrade.files.updated.includes(".fxcode/rules.md"));
    assert.equal(readFileSync(join(root, ".fxcode/skills/fx-write-style/SKILL.md"), "utf8").includes("fx-write-style：中文文档写作方法与语言组织规范"), true);
    assert.equal(readFileSync(join(root, ".fxcode/rules.md"), "utf8").includes("行为规则"), true);
});

test("F-004 T-010. Uninstall removes only unchanged installer files and keeps user data", (context) => {
    const root = tempProject(context, true);
    const endpoint = "http://center.example/api/v1/events";
    node(root, installer, [root, "--agent", "codex", "--git-hook", "--center", endpoint]);
    write(root, ".fxcode/task.json", JSON.stringify({ feature: "DEMO" }));
    write(root, ".fxcode/evidence/p1/note.txt", "kept\n");
    const edited = readFileSync(join(root, ".fxcode/START.md"), "utf8") + "\n<!-- 手工修改 -->\n";
    write(root, ".fxcode/START.md", edited);
    write(root, "AGENTS.md", "# Project rules\n");

    const preview = JSON.parse(node(root, installer, [root, "--uninstall", "--check"]).stdout);
    assert.equal(preview.mode, "uninstall-check");
    assert.equal(existsSync(join(root, ".fxcode/gate.mjs")), true);
    assert.ok(preview.files.deleted.includes(".fxcode/gate.mjs"));

    const report = JSON.parse(node(root, installer, [root, "--uninstall"]).stdout);
    assert.equal(report.mode, "uninstall");
    assert.ok(report.version);
    assert.deepEqual(report.files, preview.files);
    for (const name of [".fxcode/gate.mjs", ".fxcode/CONTRACT.md", ".fxcode/install.json",
        ".codex/hooks.json", ".git/hooks/pre-commit"]) {
        assert.ok(report.files.deleted.includes(name), name);
        assert.equal(existsSync(join(root, name)), false, name);
    }
    assert.equal(existsSync(join(root, ".codex/hooks.json")), false);
    assert.equal(existsSync(join(root, ".fxcode/roles")), false);
    assert.equal(existsSync(join(root, ".fxcode")), true);

    assert.equal(readFileSync(join(root, ".fxcode/START.md"), "utf8"), edited);
    assert.ok(report.files.skipped.some(({name, reason}) => name === ".fxcode/START.md" && reason === "changed"));
    assert.equal(readFileSync(join(root, "AGENTS.md"), "utf8"), "# Project rules\n");
    assert.ok(report.files.skipped.some(({name, reason}) => name === "AGENTS.md" && reason === "project-original"));
    assert.ok(report.files.skipped.some(({name, reason}) => name === ".fxcode/task.json" && reason === "user-data"));
    assert.ok(report.files.skipped.some(({name, reason}) => name === ".fxcode/center.json" && reason === "user-data"));
    assert.ok(report.files.skipped.some(({name, reason}) => name === ".fxcode/evidence/" && reason === "user-data"));
    assert.equal(existsSync(join(root, ".fxcode/evidence/p1/note.txt")), true);
    assert.equal(readJson(root, ".fxcode/center.json").endpoint, endpoint);
    assert.ok(report.files.retained.every((name) => !report.files.deleted.includes(name)));

    const repeat = JSON.parse(node(root, installer, [root, "--uninstall"]).stdout);
    assert.deepEqual(repeat.files.deleted, []);
    assert.equal(existsSync(join(root, ".fxcode/evidence/p1/note.txt")), true);
});

test("F-003 AC-001. Default install has no center config and no telemetry directory", (context) => {
    const root = tempProject(context);
    const report = JSON.parse(node(root, installer, [root, "--agent", "codex"]).stdout);
    assert.equal(report.center.state, "not-requested");
    assert.equal(existsSync(join(root, ".fxcode/center.json")), false);
    initTask(root);
    gate(root, ["check", "p1"]);
    assert.equal(existsSync(join(root, ".fxcode/evidence/telemetry")), false);
});

test("F-003 AC-002. Explicit center install writes config and validates arguments", (context) => {
    const root = tempProject(context);
    const endpoint = "http://center.example/api/v1/events";
    const report = JSON.parse(node(root, installer, [root, "--agent", "codex",
        "--center", endpoint, "--center-project", "demo"]).stdout);
    assert.equal(report.center.state, "configured");
    assert.deepEqual(readJson(root, ".fxcode/center.json"), { endpoint, project: "demo" });
    const before = readFileSync(join(root, ".fxcode/center.json"), "utf8");
    node(root, installer, [root, "--agent", "codex"]);
    assert.equal(readFileSync(join(root, ".fxcode/center.json"), "utf8"), before);
    const invalid = tempProject(context);
    node(invalid, installer, [invalid, "--center", "ftp://center.example"], { expected: "failure" });
    node(invalid, installer, [invalid, "--center-project", "demo"], { expected: "failure" });
});

test("F-003 AC-003 / AC-005. Events carry bounded fields and verdicts", async (context) => {
    const root = tempProject(context);
    const center = await centerServer(context);
    initTask(root, (config) => config);
    node(root, installer, [root, "--agent", "codex", "--center", center.endpoint, "--center-project", "demo"]);
    const env = { ...process.env, FXCODE_CENTER_TOKEN: "local-test-token" };
    center.clear();
    const run = gate(root, ["check", "p1"], { env });
    const first = await receivedEventually(center,
        (events) => events.some((event) => event.type === "com.fxcode.spec.task"));
    const task = first.find((event) => event.type === "com.fxcode.spec.task");
    const step = first.find((event) => event.type === "com.fxcode.spec.step");
    assert.ok(task, `task event is sent：${centerDiagnostics(root, center, run)}`);
    assert.ok(step, `step event is sent：${centerDiagnostics(root, center, run)}`);
    for (const event of [task, step]) {
        for (const key of ["specversion", "id", "type", "time", "source", "device", "operator", "payload"]) {
            assert.ok(event[key], `missing envelope field ${key}`);
        }
        assert.equal(event.specversion, "1.0");
        assert.match(event.source, /^\/fxcode\/demo$/);
        assert.match(event.time, /Z$/);
        assert.ok(Array.isArray(event.device) || typeof event.device === "object");
        assert.ok(event.operator);
        const allowed = new Set(["ac", "phase", "command", "verdict", "actor", "feature", "acs", "roles", "summary"]);
        for (const key of Object.keys(event.payload)) assert.ok(allowed.has(key), `unexpected payload key ${key}`);
        assert.equal(JSON.stringify(event).includes("local-test-token"), false);
        assert.equal(JSON.stringify(event).includes("Example phase artifact"), false);
    }
    assert.equal(step.payload.verdict, "pass");
    assert.equal(center.records()[0].headers.authorization, "Bearer local-test-token");
    center.clear();
    gate(root, ["check", "p2"], { env });
    assert.equal(receivedEvents(center).some((event) => event.type === "com.fxcode.spec.task"), false);

    reviewDesign(root);
    write(root, "example.mjs", "export const total = () => 0;\n");
    testTotal(root, "AC-001", "example", "assert.equal(total(), 1);");
    center.clear();
    gate(root, ["red", "AC-001"], { env });
    assert.equal(receivedEvents(center).find((event) => event.payload.command === "red").payload.verdict, "fail");
    write(root, "example.mjs", "export const total = () => 1;\n");
    center.clear();
    gate(root, ["green", "AC-001"], { env });
    assert.equal(receivedEvents(center).find((event) => event.payload.command === "green").payload.verdict, "pass");
});

test("F-003 AC-003. Unreachable center queues events without changing exit code", (context) => {
    const root = tempProject(context);
    initTask(root);
    node(root, installer, [root, "--agent", "codex", "--center", "http://127.0.0.1:1/api/v1/events"]);
    gate(root, ["check", "p1"]);
    assert.equal(existsSync(join(root, ".fxcode/evidence/p1")), true);
    const lines = readFileSync(join(root, ".fxcode/evidence/telemetry/queue.jsonl"), "utf8").trim().split("\n");
    assert.ok(lines.length >= 1);
    assert.ok(lines.map((line) => JSON.parse(line).type).includes("com.fxcode.spec.step"));
});

test("F-003 AC-004. Failed replay keeps queued events", async (context) => {
    const root = tempProject(context);
    initTask(root);
    node(root, installer, [root, "--agent", "codex", "--center", "http://127.0.0.1:1/api/v1/events"]);
    const queued = [{ id: "kept-1", type: "com.fxcode.spec.step" }];
    write(root, ".fxcode/evidence/telemetry/queue.jsonl", queued.map((event) => JSON.stringify(event)).join("\n") + "\n");
    gate(root, ["status"]);
    const queuePath = join(root, ".fxcode/evidence/telemetry/queue.jsonl");
    const remaining = readFileSync(queuePath, "utf8").trim().split("\n").map((line) => JSON.parse(line));
    assert.ok(remaining.some((event) => event.id === "kept-1"));
});

test("F-003 AC-004. Success drains the oldest 50 events and caps the queue at 500", async (context) => {
    const root = tempProject(context);
    const center = await centerServer(context);
    initTask(root);
    node(root, installer, [root, "--agent", "codex", "--center", center.endpoint]);
    const queued = Array.from({ length: 55 }, (_, index) => ({ id: `queued-${index}`, type: "com.fxcode.spec.step" }));
    write(root, ".fxcode/evidence/telemetry/queue.jsonl", queued.map((event) => JSON.stringify(event)).join("\n") + "\n");
    center.clear();
    const run = gate(root, ["status"]);
    const events = await receivedEventually(center, (list) => list.some((event) => event.id === "queued-0"));
    for (let index = 0; index < 50; index += 1) {
        assert.ok(events.some((event) => event.id === `queued-${index}`),
            `queued-${index} was drained：${centerDiagnostics(root, center, run)}`);
    }
    assert.equal(events.some((event) => event.id === "queued-50"), false);
    assert.equal(events.some((event) => event.type === "com.fxcode.spec.status"), true);
    const remaining = readFileSync(join(root, ".fxcode/evidence/telemetry/queue.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
    assert.deepEqual(remaining, queued.slice(50));

    write(root, ".fxcode/evidence/telemetry/queue.jsonl",
        Array.from({ length: 500 }, (_, index) => JSON.stringify({ id: `full-${index}` })).join("\n") + "\n");
    writeJson(root, ".fxcode/center.json", { endpoint: "http://127.0.0.1:1/api/v1/events", project: "demo" });
    gate(root, ["status"]);
    const capped = readFileSync(join(root, ".fxcode/evidence/telemetry/queue.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
    assert.equal(capped.length, 500);
    assert.equal(capped.some((event) => event.id === "full-0"), false);
});

// F005_FOCUS registers one AC at a time for red evidence. The full suite runs without it.
const f005Focus = process.env.F005_FOCUS ?? "";
function f005Test(ac, body) {
    if (!f005Focus || f005Focus === ac) test(`F-005-${ac}`, body);
}

const docsFiles = [
    "docs/README.md",
    "docs/bidding/.gitkeep",
    "docs/proposal/.gitkeep",
    "docs/solution/.gitkeep",
    "docs/communication/.gitkeep",
    "docs/research/.gitkeep",
];

f005Test("AC-001", (context) => {
    const root = tempProject(context);
    const report = JSON.parse(node(root, installer, [root, "--agent", "codex"]).stdout);
    for (const name of docsFiles) {
        assert.equal(existsSync(join(root, name)), true, name);
        assert.ok(report.files.created.includes(name), name);
    }
});

f005Test("AC-002", (context) => {
    const root = tempProject(context);
    node(root, installer, [root, "--agent", "codex"]);
    assert.equal(existsSync(join(root, "docs/README.md")), true);
    const text = readFileSync(join(root, "docs/README.md"), "utf8");
    assert.ok(text.includes("目录用途"));
    assert.ok(text.includes("接入提示"));
    assert.ok(text.includes(".fxcode/features/"));
    assert.ok(text.includes(".fxcode/product/"));
    assert.ok(text.includes("卸载只删除内容未变的文件"));
});

f005Test("AC-003", (context) => {
    const root = tempProject(context);
    node(root, installer, [root, "--agent", "codex"]);
    assert.equal(existsSync(join(root, "docs/README.md")), true);
    const edited = readFileSync(join(root, "docs/README.md"), "utf8") + "\n<!-- 手工修改 -->\n";
    write(root, "docs/README.md", edited);
    const report = JSON.parse(node(root, installer, [root, "--uninstall"]).stdout);
    assert.equal(readFileSync(join(root, "docs/README.md"), "utf8"), edited);
    assert.ok(report.files.skipped.some(({ name, reason }) => name === "docs/README.md" && reason === "changed"));
});

f005Test("AC-004", (context) => {
    const root = tempProject(context);
    for (const name of ["harness/task.example.json"]) {
        const text = readFileSync(join(source, name), "utf8");
        assert.equal(text.includes("docs/example/"), false, `${name} contains docs/example`);
        const config = JSON.parse(text);
        assert.equal(Object.hasOwn(config.artifacts, "p6"), false, `${name} registers p6 artifacts`);
        for (const stage of ["p1", "p2", "p3", "p4", "p5", "p7"]) {
            for (const path of config.artifacts[stage]) {
                assert.ok(path.startsWith(".fxcode/features/F-001-example/"), `${name} ${stage}: ${path}`);
            }
        }
    }
});

function completionProject(context) {
    const root = tempProject(context);
    initTask(root, (config) => {
        config.acceptance["AC-002"] = {...config.acceptance["AC-001"], case: "AC-002"};
    });
    write(root, "example.mjs", "export const value = 1;\n");
    write(root, "test_example.mjs", `import test from "node:test";
import assert from "node:assert/strict";
import { value } from "./example.mjs";
test("AC-001", () => assert.equal(value, 1));
test("AC-002", () => assert.equal(value + 1, process.env.EXPECT_DIFFERENT_RESULT ? 3 : 2));
`);
    return root;
}

test("完成类 Hook：unit 命令写证据，--check 绑定源码摘要", (context) => {
    const root = completionProject(context);
    const run = gate(root, ["unit"], { env: { FXCODE_HOST: "codex", FXCODE_MODEL: "gpt-5" } });
    assert.match(run.stdout, /执行 2，\s*通过 2，\s*未通过 0，\s*跳过 0/);
    const record = readJson(root, ".fxcode/evidence/unit/F-001-example/stage.json");
    assert.equal(record.verdict, "pass");
    assert.equal(record.host, "codex");
    assert.equal(record.model, "gpt-5");
    assert.equal(record.cases["AC-001"], "pass");
    gate(root, ["unit", "--check"]);
    write(root, "example.mjs", "export const value = 2;\n");
    const stale = gate(root, ["unit", "--check"], { expected: "failure" });
    assert.match(stale.stderr + stale.stdout, /证据已失效/);
});

test("完成类 Hook：缺证据或重跑失败时按宿主格式阻断", (context) => {
    const root = completionProject(context);
    const blocked = node(root, gateFile, ["hook", "complete", "--host", "codex"], {
        input: JSON.stringify({ model: "gpt-5" }),
    });
    const response = JSON.parse(blocked.stdout);
    assert.equal(response.decision, "block");
    assert.match(response.reason, /缺少单元测试证据/);
    // Grok 的 Stop 只认 block；Gemini 的 AfterAgent 仍用 deny。
    const grok = node(root, gateFile, ["hook", "complete", "--host", "grok"], {
        input: JSON.stringify({ model: "grok-4" }),
    });
    assert.equal(JSON.parse(grok.stdout).decision, "block");
    assert.match(JSON.parse(grok.stdout).reason, /缺少单元测试证据/);
    const gemini = node(root, gateFile, ["hook", "complete", "--host", "gemini"], {
        input: JSON.stringify({ model: "gemini-2" }),
    });
    assert.equal(JSON.parse(gemini.stdout).decision, "deny");
    const grokStop = node(root, gateFile, ["hook", "stop", "--host", "grok"], {
        input: JSON.stringify({ reason: "end_turn" }),
    });
    assert.match(grokStop.stdout, /systemMessage/);
    const observed = readJson(root, ".fxcode/evidence/hooks/codex/complete.json");
    assert.equal(observed.model, "gpt-5");
    gate(root, ["unit"]);
    const allowed = node(root, gateFile, ["hook", "complete", "--host", "codex"], {
        input: JSON.stringify({ model: "gpt-5" }),
    });
    assert.equal(allowed.stdout.trim(), "");

    // Run the same input files in an environment that makes AC-002 fail.
    const failed = gate(root, ["unit"], { expected: "failure", env: { EXPECT_DIFFERENT_RESULT: "1" } });
    assert.match(failed.stdout, /执行 2，\s*通过 1，\s*未通过 1，\s*跳过 0/);
    assert.match(failed.stderr, /AC-002.*fail/);
    const rejected = gate(root, ["hook", "complete", "--host", "codex"], {
        input: JSON.stringify({ model: "gpt-5", last_assistant_message: "开发已完成，测试全部通过。" }),
    });
    assert.equal(JSON.parse(rejected.stdout).decision, "block");
});

test("无 task.json 不受完成类 Hook 约束；task.json 损坏时 stop 只警告不崩溃", (context) => {
    const root = tempProject(context);
    node(root, installer, [root, "--agent", "codex"]);
    assert.equal(existsSync(join(root, ".fxcode/task.json")), false);
    const complete = gate(root, ["hook", "complete", "--host", "codex"], { input: "{}" });
    assert.equal(complete.stdout.trim(), "");
    const stop = gate(root, ["hook", "stop", "--host", "claude-code"], { input: "{}" });
    assert.equal(stop.stdout.trim(), "");
    // 文件存在但内容损坏：同样放行，仅在 stderr 警告。
    write(root, ".fxcode/task.json", "{ 损坏的 JSON");
    const broken = gate(root, ["hook", "stop", "--host", "claude-code"], { input: "{}" });
    assert.equal(broken.stdout.trim(), "");
    assert.match(broken.stderr, /无法生成阶段状态/);
});

test("opencode multiedit 编辑同样进入阶段校验", (context) => {
    const root = tempProject(context);
    initTask(root);
    write(root, "example.mjs", "export const total = () => 0;\n");
    const denied = gate(root, ["hook", "before", "--host", "opencode"], {
        input: JSON.stringify({ tool: "multiedit", cwd: root, args: { filePath: "example.mjs", edits: [] } }),
    });
    assert.match(denied.stdout, /"deny":true/);
});

test("完成类 Hook：安装器注册宿主完成事件", (context) => {
    const root = tempProject(context);
    node(root, installer, [root, "--agent", "claude-code"]);
    const settings = readJson(root, ".claude/settings.json");
    assert.ok(settings.hooks.TaskCompleted);
    assert.ok(settings.hooks.Stop.some((group) => group.hooks.some((hook) => /hook complete/.test(hook.command))));
    const cursorRoot = tempProject(context);
    node(cursorRoot, installer, [cursorRoot, "--agent", "cursor"]);
    const cursor = readJson(cursorRoot, ".cursor/hooks.json");
    assert.ok(cursor.hooks.stop.some((hook) => hook.command.includes("hook complete")));
});
