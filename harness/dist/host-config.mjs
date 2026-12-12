import { readFileSync } from "node:fs";
import { join } from "node:path";
function json(name, data) {
    return { name, content: Buffer.from(JSON.stringify(data, null, 2) + "\n") };
}
// Agent hooks run from their own working directory. Resolve the installed gate without Git.
function shellCommand(host, event, rootVariable) {
    const preferredRoot = rootVariable ? `process.env.${rootVariable}||` : "";
    const launcher = [
        "import{existsSync}from'node:fs'",
        "import{dirname,join}from'node:path'",
        "import{pathToFileURL}from'node:url'",
        `let dir=${preferredRoot}process.cwd()`,
        "let path",
        "for(;;){path=join(dir,'.fxcode/gate.mjs');if(existsSync(path))break;const parent=dirname(dir);if(parent===dir)process.exit(0);dir=parent}",
        "process.argv.splice(1,0,path)",
        "await import(pathToFileURL(path).href)",
    ].join(";");
    return `node --input-type=module -e ${JSON.stringify(launcher)} hook ${event} --host ${host}`;
}
function group(hook, matcher) {
    return [{ ...(matcher ? { matcher } : {}), hooks: [hook] }];
}
function claudeCode() {
    // 与其他宿主使用同一套向上查找的启动器：不依赖宿主变量是否在 args 中展开。
    const handler = (event) => ({
        type: "command",
        command: shellCommand("claude-code", event, "CLAUDE_PROJECT_DIR"),
    });
    return [json(".claude/settings.json", {
            hooks: {
                SessionStart: group(handler("start")),
                PreToolUse: [
                    group(handler("before"), "Write|Edit")[0],
                    group(handler("before"), "Bash")[0],
                    group(handler("before"), "apply_patch")[0],
                ],
                PostToolUse: [group(handler("after"), "Write|Edit")[0], group(handler("after"), "apply_patch")[0]],
                TaskCompleted: group(handler("complete")),
                Stop: [...group(handler("stop")), ...group(handler("complete"))],
            },
        })];
}
function cursor() {
    const handler = (event, matcher) => [{
            command: shellCommand("cursor", event, "CURSOR_PROJECT_DIR"),
            ...(matcher ? { matcher } : {}),
        }];
    return [json(".cursor/hooks.json", {
            version: 1,
            hooks: {
                sessionStart: handler("start"),
                preToolUse: [
                    ...handler("before", "Write|Edit|Delete"),
                    ...handler("before", "Shell"),
                ],
                postToolUse: handler("after", "Write|Edit|Delete"),
                stop: [...handler("stop"), ...handler("complete")],
            },
        })];
}
function gemini() {
    const handler = (event) => ({
        type: "command",
        name: `fxcode-${event}`,
        command: shellCommand("gemini", event),
    });
    const edits = "^(write_file|replace)$";
    return [json(".gemini/settings.json", {
            hooks: {
                SessionStart: group(handler("start")),
                BeforeTool: [group(handler("before"), edits)[0], group(handler("before"), "^run_shell_command$")[0]],
                AfterTool: group(handler("after"), edits),
                AfterAgent: group(handler("complete")),
                SessionEnd: group(handler("stop")),
            },
        })];
}
function copilot() {
    const handler = (event, matcher) => [{
            type: "command",
            command: shellCommand("copilot", event),
            cwd: ".",
            ...(matcher ? { matcher } : {}),
        }];
    const writeTools = "create|edit|str_replace_editor|apply_patch";
    return [json(".github/hooks/fxcode.json", {
            version: 1,
            hooks: {
                sessionStart: handler("start"),
                preToolUse: [...handler("before", writeTools), ...handler("before", "bash|shell")],
                postToolUse: handler("after", writeTools),
                sessionEnd: handler("stop"),
                agentStop: handler("complete"),
            },
        })];
}
function grok() {
    const handler = (event) => ({
        type: "command",
        command: shellCommand("grok", event, "GROK_WORKSPACE_ROOT"),
    });
    return [json(".grok/hooks/fxcode.json", {
            hooks: {
                SessionStart: group(handler("start")),
                PreToolUse: [group(handler("before"), "^apply_patch$")[0], group(handler("before"), "^run_terminal_command$")[0]],
                PostToolUse: group(handler("after"), "^apply_patch$"),
                Stop: [...group(handler("stop")), ...group(handler("complete"))],
            },
        })];
}
function openCode(source) {
    return [
        json(".opencode/plugins/fxcode/package.json", {
            name: "fxcode-project-hooks",
            type: "module",
            exports: { ".": "./index.js" },
        }),
        {
            name: ".opencode/plugins/fxcode/index.js",
            content: Buffer.from('export { default } from "../../../.fxcode/opencode-plugin.mjs";\n'),
        },
        { name: ".fxcode/opencode-plugin.mjs", content: readFileSync(join(source, "opencode-plugin.mjs")) },
    ];
}
function entry(name, source, header = "") {
    return { name, content: Buffer.from(header + readFileSync(join(source, "entry.md"), "utf8")), entry: true };
}
// Cursor loads project rules from .mdc files only when the front matter asks for it.
const cursorHeader = "---\ndescription: 项目开发规范入口\nalwaysApply: true\n---\n\n";
const registrations = {
    codex: (source) => [
        { name: ".codex/hooks.json", content: readFileSync(join(source, "hooks.json")) },
        entry("AGENTS.md", source),
    ],
    "claude-code": (source) => [...claudeCode(), entry("CLAUDE.md", source)],
    cursor: (source) => [...cursor(), entry(".cursor/rules/fxcode.mdc", source, cursorHeader)],
    gemini: (source) => [...gemini(), entry("GEMINI.md", source)],
    copilot: (source) => [...copilot(), entry(".github/copilot-instructions.md", source)],
    opencode: (source) => [...openCode(source), entry("AGENTS.md", source)],
    grok: (source) => [...grok(), entry("AGENTS.md", source)],
};
/** Select project hook files for a known host. Each generated configuration follows its own host protocol. */
export function hostFiles(host, source) {
    return Object.hasOwn(registrations, host) ? registrations[host](source) : [];
}
