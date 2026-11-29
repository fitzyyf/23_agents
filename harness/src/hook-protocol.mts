export const HOOK_HOSTS = [
  "codex", "claude-code", "cursor", "gemini", "copilot", "opencode", "grok",
] as const;
export const HOOK_EVENTS = ["start", "before", "after", "stop", "complete"] as const;
export type HookHost = typeof HOOK_HOSTS[number];
export type HookEvent = typeof HOOK_EVENTS[number];
type JsonObject = Record<string, unknown>;

const PATCH_PATH = /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gmu;
const EDIT_TOOLS: Record<HookHost, readonly string[]> = {
  codex: ["apply_patch"],
  "claude-code": ["Write", "Edit"],
  cursor: ["Write", "Edit", "Delete"],
  gemini: ["write_file", "replace"],
  copilot: ["create", "edit", "str_replace_editor", "apply_patch", "Write", "Edit"],
  opencode: ["write", "edit", "apply_patch"],
  grok: ["apply_patch"],
};

function jsonObject(value: unknown): JsonObject | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as JsonObject
    : undefined;
}

function readArguments(value: unknown): JsonObject | undefined {
  if (typeof value !== "string") return jsonObject(value);
  try {
    return jsonObject(JSON.parse(value));
  } catch {
    return undefined;
  }
}

function nonemptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Resolve the SDK aliases while preserving older Codex and Claude edit calls. */
export function hookHost(name: string | undefined, payload: JsonObject | undefined): HookHost | undefined {
  if (name === "claude") return "claude-code";
  if (name === undefined) {
    return payload?.tool_name === "Write" || payload?.tool_name === "Edit" ? "claude-code" : "codex";
  }
  return HOOK_HOSTS.find((host) => host === name);
}

/** Decode the input object and discard all unrecognized wire formats. */
export function hookPayload(raw: string): JsonObject | undefined {
  if (!raw.trim()) return undefined;
  try {
    return jsonObject(JSON.parse(raw));
  } catch {
    return undefined;
  }
}

/** Return only concrete paths from a host's supported file-edit tools. */
export function hookEdit(host: HookHost, payload: JsonObject): {cwd?: string; paths: string[]} | undefined {
  const {tool_name, toolName, tool, tool_input, toolInput, toolArgs, args, cwd} = payload;
  const name = tool_name ?? toolName ?? tool;
  if (!EDIT_TOOLS[host].some((candidate) => candidate === name)) return undefined;

  const value = tool_input ?? toolInput ?? toolArgs ?? args;
  const input = readArguments(value);
  const workdir = typeof cwd === "string" ? cwd : undefined;
  if (name === "apply_patch") {
    const patch = input?.patch ?? input?.input ?? input?.command ?? value;
    if (!nonemptyString(patch)) throw new Error("缺少补丁命令");
    const paths = Array.from(patch.matchAll(PATCH_PATH), (match) => match[1]);
    if (!paths.length) throw new Error("无法识别补丁的目标文件");
    return {cwd: workdir, paths};
  }

  // The Copilot editor can read a file without changing it.
  if (name === "str_replace_editor" && input?.command === "view") return undefined;
  const path = input?.file_path ?? input?.filePath ?? input?.path ?? input?.target_file;
  if (!nonemptyString(path)) throw new Error("缺少编辑文件路径");
  return {cwd: workdir, paths: [path]};
}

// 只拦改变窗格结构的命令；只读命令（capture、inspect、display-message、list-* 等）放行。
const SHELL_TOOLS: Record<HookHost, readonly string[]> = {
  codex: [],
  "claude-code": ["Bash"],
  cursor: [],
  gemini: [],
  copilot: [],
  opencode: [],
  grok: [],
};
const PANE_MUTATIONS = /\b(?:rex\s+[^&;|]*\b(?:split|new-session|new-window|move|block\s+close|block\s+launch)|tmux\s+[^&;|]*\b(?:split-window|new-session|new-window|join-pane|kill-pane|resize-pane|kill-session|kill-server))\b/;

/** Reject direct pane-structure changes so team members only come from team-terminal. */
export function hookShell(host: HookHost, payload: JsonObject): string | undefined {
  const {tool_name, toolName, tool, tool_input, toolInput, toolArgs, args} = payload;
  const name = tool_name ?? toolName ?? tool;
  if (!SHELL_TOOLS[host].some((candidate) => candidate === name)) return undefined;
  const value = tool_input ?? toolInput ?? toolArgs ?? args;
  const input = readArguments(value);
  const shellCommand = input?.command;
  if (!nonemptyString(shellCommand)) return undefined;
  if (!PANE_MUTATIONS.test(shellCommand)) return undefined;
  return "组队成员窗格只能由 node .fxcode/team-terminal.mjs dispatch 创建与调整（dev-team.md 第 4.1.2 节）。"
    + "不手工搭窗。出路二选一：用派工命令；或回组队询问改 subagent 通道。";
}

/** Encode a denied edit using the runtime's native response fields. */
export function hookDenial(host: HookHost, message: string): JsonObject {
  switch (host) {
    case "cursor":
      return {permission: "deny", user_message: message, agent_message: message};
    case "gemini":
    // Grok reads both spellings; use its walkthrough's top-level form.
    case "grok":
      return {decision: "deny", reason: message};
    case "copilot":
      return {permissionDecision: "deny", permissionDecisionReason: message};
    case "opencode":
      return {deny: true, message};
    default:
      return {hookSpecificOutput: {
        hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: message,
      }};
  }
}

/** Encode a blocked completion using the host's native continue/retry fields. */
export function hookBlock(host: HookHost, message: string): JsonObject {
  switch (host) {
    case "cursor":
      return {followup_message: message};
    case "gemini":
      return {decision: "deny", reason: message};
    case "copilot":
      return {decision: "block", reason: message};
    case "opencode":
      return {deny: true, message};
    default:
      return {decision: "block", reason: message};
  }
}

/** Encode advisory feedback without scheduling another model turn. */
export function hookAdvice(host: HookHost, event: "start" | "after" | "stop", message: string): JsonObject | undefined {
  if (event === "stop") {
    return host === "codex" || host === "claude-code" || host === "grok"
      ? {systemMessage: message}
      : undefined;
  }
  const hookEventName = event === "start" ? "SessionStart" : "PostToolUse";
  switch (host) {
    case "cursor":
      return {additional_context: message};
    case "gemini":
      return {hookSpecificOutput: {additionalContext: message}};
    case "copilot":
      return {additionalContext: message};
    case "opencode":
      return {message};
    case "grok":
      if (event === "start") return undefined;
      return {hookSpecificOutput: {hookEventName, additionalContext: message}};
    default:
      return {hookSpecificOutput: {hookEventName, additionalContext: message}};
  }
}
