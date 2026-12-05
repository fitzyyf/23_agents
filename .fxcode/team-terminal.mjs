import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  accessSync, closeSync, constants, existsSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, unlinkSync, writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, delimiter, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { setTimeout as delay } from "node:timers/promises";

const script = fileURLToPath(import.meta.url);
const agents = ["claude", "codex", "grok", "pi", "agy", "opencode"];
const memberWidth = 32;
const memberHeight = 8;
const leadWidth = 40;
const leadHeight = 10;
const memberShare = 35;
const waitForSize = 250;
// Codex treats Enter as a newline for 120 ms after a burst of typed characters
// (codex-rs/tui/src/bottom_pane/paste_burst.rs, PASTE_ENTER_SUPPRESS_WINDOW).
const submitDelay = 500;
const readyPollMs = 250;
const readyTimeoutMs = 10_000;
const readySilentGraceMs = 500;
const readyStableTicks = 3;
const token = /^[\p{L}\p{N}][\p{L}\p{N}._:-]*$/u;
// 成员编号禁止含 `:`，避免与标签绑定分隔符冲突。
const memberToken = /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u;
const modelName = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]*$/;
const thinkingName = /^[a-z][a-z0-9-]*$/;
// 成员窗格标签 = `fxcode-<hash12>-<成员编号>:<程序>:<模型>:<思考级别>`。
// 绑定信息随标签存在窗格里，终端快照即事实，不另设登记文件。
// 模型名允许 `:`，绑定时统一替换为 `；` 防止分隔符冲突，读取时换回。
const bindSeparator = ":";
const encodeModel = (model) => (model ?? "默认模型").replaceAll(":", "；");
const decodeModel = (model) => model.replaceAll("；", ":");
// Each program lists its own levels in `--help`. Pi only warns on an unknown
// level and Codex accepts any string, so the dispatcher checks the vocabulary.
// OpenCode has no thinking switch in its interactive interface.
const thinkingLevels = {
  claude: ["low", "medium", "high", "xhigh", "max"],
  codex: ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"],
  grok: ["low", "medium", "high"],
  pi: ["off", "minimal", "low", "medium", "high", "xhigh", "max"],
  agy: ["low", "medium", "high", "xhigh", "max"],
};

const isWindows = process.platform === "win32";
const defaultRexPaths = [
  join(homedir(), "Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex"),
];

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function requireUnzoomed(zoomed) {
  if (zoomed) throw Object.assign(new Error("请先取消窗格缩放"), { code: "WINDOW_ZOOMED" });
}

function isExecutableFile(path) {
  if (!path) return false;
  try {
    if (!statSync(path).isFile()) return false;
    accessSync(path, constants.X_OK);
    return true;
  } catch (error) {
    if (["ENOENT", "ENOTDIR", "EACCES"].includes(error.code)) return false;
    throw error;
  }
}

function findExecutable(name) {
  const paths = (process.env.PATH ?? "").split(delimiter).filter(Boolean);
  // Windows 上成员程序多为 npm 的 .cmd/.exe 垫片，须按 PATHEXT 逐个补后缀探测。
  const extensions = isWindows
    ? (process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean).map((ext) => ext.toLowerCase())
    : [""];
  for (const directory of paths) {
    const direct = resolve(directory, name);
    if (isExecutableFile(direct)) return direct;
    for (const extension of extensions) {
      if (!extension) continue;
      const candidate = resolve(directory, `${name}${extension}`);
      if (isExecutableFile(candidate)) return candidate;
    }
  }
}

// Node 在 Windows 上拒绝直接 spawn .cmd/.bat（CVE-2024-27980 防护），必须经 shell。
// 代价：含内嵌引号的参数（如 codex 的 -c model_reasoning_effort="high"）可能被 cmd.exe 改写。
function needsShell(program) {
  return isWindows && /\.(cmd|bat)$/i.test(program);
}

function cleanTerminalEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  // 终端 API 调用不依赖也不信任外部注入的 TMUX / REX_* 环境变量。
  delete env.TMUX;
  delete env.TMUX_PANE;
  delete env.REX_BLOCK;
  delete env.REX_SESSION;
  delete env.REX_SERVER;
  return env;
}

function command(program, args, options = {}) {
  const result = spawnSync(program, args, {
    encoding: "utf8",
    timeout: 5000,
    shell: needsShell(program),
    ...options,
  });
  requireValue(result.status === 0, `${basename(program)} ${args[0]} 失败（${result.error?.code ?? result.status ?? "中断"}）`);
  return result.stdout.trim();
}

function tryCommand(program, args, options = {}) {
  const result = spawnSync(program, args, {
    encoding: "utf8",
    timeout: 5000,
    shell: needsShell(program),
    ...options,
  });
  return result.status === 0 ? result.stdout.trim() : undefined;
}

function safeRealpath(path) {
  if (!path) return undefined;
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

function inWorkspace(candidatePath, root) {
  const candidate = safeRealpath(candidatePath);
  const workspace = safeRealpath(root);
  if (!candidate || !workspace) return false;
  // Windows 路径大小写不敏感，统一小写后再比较。
  const normalize = (value) => (isWindows ? value.toLowerCase() : value);
  const [left, right] = [normalize(candidate), normalize(workspace)];
  return left === right || left.startsWith(`${right}${sep.toLowerCase()}`) || left.startsWith(`${right}\\`);
}

/** POSIX：单次 ps 拉全量 pid -> ppid -> 命令行表。 */
function readPosixProcessTable() {
  const ps = findExecutable("ps") ?? "/bin/ps";
  if (!isExecutableFile(ps)) return [];
  const raw = tryCommand(ps, ["-axo", "pid=,ppid=,args="]);
  if (!raw) return [];
  const table = [];
  for (const line of raw.split("\n")) {
    const match = line.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/);
    if (match) table.push({ pid: Number(match[1]), ppid: Number(match[2]), args: match[3].trim() });
  }
  return table;
}

/** Windows：无 ps/lsof，用 PowerShell CIM 一次拉全量进程表（含命令行）。 */
function readWindowsProcessTable() {
  const powershell = findExecutable("powershell") ?? findExecutable("pwsh");
  if (!powershell) return [];
  const script = "Get-CimInstance Win32_Process "
    + "| Select-Object ProcessId,ParentProcessId,CommandLine,Name "
    + "| ConvertTo-Json -Compress -Depth 2";
  const raw = tryCommand(powershell, ["-NoProfile", "-NonInteractive", "-Command", script], { timeout: 10_000 });
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    // 受权限限制拿不到 CommandLine 的进程退回进程名，保证链路仍可向上走。
    return rows.filter((row) => row && row.ProcessId).map((row) => ({
      pid: Number(row.ProcessId),
      ppid: Number(row.ParentProcessId),
      args: String(row.CommandLine ?? row.Name ?? "").trim(),
    }));
  } catch {
    return [];
  }
}

/** Walk kernel pid -> ppid chain from current process up to PID 1. */
function ancestorChain(startPid = process.pid) {
  const table = new Map();
  for (const entry of isWindows ? readWindowsProcessTable() : readPosixProcessTable()) {
    table.set(entry.pid, entry);
  }
  const chain = [];
  let current = startPid;
  const seen = new Set();
  while (current > 1 && !seen.has(current) && table.has(current)) {
    seen.add(current);
    const entry = table.get(current);
    chain.push(entry);
    current = entry.ppid;
  }
  return chain;
}

function findMuxAncestors(chain) {
  let tmux;
  let rex;
  for (let index = 0; index < chain.length; index += 1) {
    const { pid, args } = chain[index];
    const childPid = index > 0 ? chain[index - 1].pid : undefined;
    // Windows 命令行用反斜杠且带 .exe 后缀，两种写法都接受。
    if (!tmux && /^(?:.*[\\/])?tmux(?:\.exe)?(?:(?:\s|:)|$)/i.test(args)) {
      tmux = { serverPid: pid, childPid, args, depth: index };
    }
    if (!rex && /\brex(?:\.exe)?\s+server\s+run\b/i.test(args)) {
      const exeMatch = args.match(/^(.*[\\/])?rex(?:\.exe)?\s+server\s+run\b/i);
      const listenMatch = args.match(/--listen(?:\s+|=)(\S+)/);
      const exeBase = exeMatch?.[1] ?? "";
      rex = {
        serverPid: pid,
        childPid,
        executable: exeBase ? `${exeBase}rex${isWindows ? ".exe" : ""}` : undefined,
        server: listenMatch?.[1],
        args,
        depth: index,
      };
    }
  }
  return { tmux, rex };
}

function findTmuxSocketsForPid(serverPid) {
  // Windows 无 lsof，也没有原生 tmux， socket 反查只在 POSIX 上有意义。
  if (isWindows) return [];
  const sockets = [];
  const lsof = findExecutable("lsof") ?? "/usr/sbin/lsof";
  if (isExecutableFile(lsof)) {
    const out = tryCommand(lsof, ["-a", "-p", String(serverPid), "-U", "-Fn"]);
    if (out) {
      for (const line of out.split("\n")) {
        if (!line.startsWith("n/") || line.includes("->")) continue;
        const candidate = line.slice(1).trim();
        if (candidate && !sockets.includes(candidate)) sockets.push(candidate);
      }
    }
  }
  return sockets;
}

function findRexExecutable(ancestorExe) {
  for (const candidate of [findExecutable("rex"), process.env.REX_BIN, ancestorExe, ...defaultRexPaths]) {
    if (isExecutableFile(candidate)) return candidate;
  }
}

function rexLeaves(layout) {
  if (layout.block_id) return [{ id: layout.block_id, rect: layout.rect }];
  const { before, after } = layout.split;
  return [...rexLeaves(before), ...rexLeaves(after)];
}

function buildRexHost(executable, { server, session, window, lead }) {
  const baseArgs = ["--autostart=false", ...(server ? ["-S", server] : [])];
  const env = cleanTerminalEnv();
  const run = (...args) => command(executable, [...baseArgs, ...args], { env });
  const json = (...args) => JSON.parse(run(...args));
  const scoped = ["-s", session];
  const scope = [...scoped, "-w", window];
  return {
    kind: "rex", lead, window, identity: session, server,
    snapshot(prefix) {
      const view = json("window", "inspect", window, ...scoped, "--json");
      requireUnzoomed(view.zoomed_block_id);
      const layer = view.layers.find(({ layout }) => layout && rexLeaves(layout).some(({ id }) => id === lead));
      requireValue(layer?.kind === "tiled", "总管必须在 Rex 的平铺窗格中");
      const labels = new Map(layer.blocks.map(({ block_id, label }) => [block_id, label]));
      const leaves = rexLeaves(layer.layout);
      const leadRect = leaves.find(({ id }) => id === lead).rect;
      const size = json("block", "call", "size", "-b", lead, ...scope);
      requireValue(size.columns > 0 && size.rows > 0, "Rex 未报告总管窗格尺寸");
      return leaves
        .filter(({ id }) => id === lead || labels.get(id)?.startsWith(prefix))
        .map(({ id, rect: [x, y, w, h] }) => ({
          id, label: labels.get(id), x: x * size.columns / leadRect[2], y: y * size.rows / leadRect[3],
          width: w * size.columns / leadRect[2], height: h * size.rows / leadRect[3],
        }));
    },
    create(anchor, horizontal, share, label, root, args) {
      const result = json("split", ...scope, "-b", anchor, "--focus=false", "--json",
        "--split", horizontal ? "right" : "below", "--ratio", String(share),
        "--label", label, "--shell=none", "-c", root, "--", ...args);
      const [id] = result.block_ids ?? [];
      requireValue(id && json("block", "inspect", id, ...scoped, "--json").block?.window_id === window,
        "Rex 成员窗格不在总管窗口");
      return id;
    },
    move(id, anchor, horizontal, share) {
      run("move", id, horizontal ? "right" : "below", anchor, ...scope, "--ratio", String(share));
    },
    resize(id, horizontal) {
      run("api", "call", "session.resize_pane", JSON.stringify({
        session_id: session, direction: horizontal ? "horizontal" : "vertical",
        before_block_id: lead, after_block_id: id, ratio: (100 - memberShare) / 100,
      }));
    },
    alive(id) {
      return Boolean(json("block", "call", "process", "-b", id, ...scope).child?.pid);
    },
    capture(id) {
      return tryCommand(executable, [...baseArgs, "capture", ...scope, "-b", id], { env }) ?? "";
    },
    async send(id, prompt) {
      run("send-key", ...scope, "-b", id, "ctrl+u");
      run("send", ...scope, "-b", id, "--", prompt);
      await delay(submitDelay);
      run("send-key", ...scope, "-b", id, "enter");
    },
    label(id, text) { run("block", "rename", id, text, ...scope); },
    close(id) { run("block", "close", id, ...scope); },
  };
}

function buildTmuxHost(executable, { socket, window, lead }) {
  const baseArgs = socket ? ["-S", socket] : [];
  const env = cleanTerminalEnv();
  const run = (...args) => command(executable, [...baseArgs, ...args], { env });
  const canonicalSocket = safeRealpath(socket || run("display-message", "-p", "-t", lead, "#{socket_path}"));
  return {
    kind: "tmux", lead, window, identity: canonicalSocket, socket: canonicalSocket,
    snapshot(prefix) {
      return run("list-panes", "-t", window,
        "-F", "#{pane_id}|#{pane_left}|#{pane_top}|#{pane_width}|#{pane_height}|#{@fxcode_team}|#{window_zoomed_flag}")
        .split("\n").map((line) => {
          const [id, x, y, width, height, label, zoomed] = line.split("|");
          requireUnzoomed(zoomed === "1");
          return { id, label, x: Number(x), y: Number(y), width: Number(width), height: Number(height) };
        }).filter(({ id, label }) => id === lead || label.startsWith(prefix));
    },
    create(anchor, horizontal, share, label, root, args) {
      const id = run("split-window", horizontal ? "-h" : "-v", "-d", "-l", `${share}%`,
        "-t", anchor, "-c", root, "-P", "-F", "#{pane_id}", ...args);
      requireValue(run("display-message", "-p", "-t", id, "#{window_id}") === window, "tmux 成员窗格不在总管窗口");
      run("set-option", "-p", "-t", id, "@fxcode_team", label);
      return id;
    },
    move(id, anchor, horizontal, share) {
      run("join-pane", horizontal ? "-h" : "-v", "-d", "-l", `${share}%`, "-s", id, "-t", anchor);
    },
    resize(_id, horizontal, { width, height }) {
      const size = Math.round((horizontal ? width : height) * (100 - memberShare) / 100);
      run("resize-pane", "-t", lead, horizontal ? "-x" : "-y", String(size));
    },
    alive(id) { return run("display-message", "-p", "-t", id, "#{pane_dead}") === "0"; },
    capture(id) {
      return tryCommand(executable, [...baseArgs, "capture-pane", "-t", id, "-p"], { env }) ?? "";
    },
    async send(id, prompt) {
      const buffer = `fxcode-${id}`;
      run("send-keys", "-t", id, "C-u");
      // tmux adds bracketed-paste markers only when the member program requested them.
      run("set-buffer", "-b", buffer, "--", prompt);
      run("paste-buffer", "-p", "-d", "-b", buffer, "-t", id);
      await delay(submitDelay);
      run("send-keys", "-t", id, "Enter");
    },
    label(id, text) { run("set-option", "-p", "-t", id, "@fxcode_team", text); },
    close(id) { run("kill-pane", "-t", id); },
  };
}

function listRexShellBlocks(executable, server) {
  const baseArgs = ["--autostart=false", ...(server ? ["-S", server] : [])];
  const env = cleanTerminalEnv();
  const tryJson = (...args) => {
    const raw = tryCommand(executable, [...baseArgs, ...args], { env });
    if (!raw) return undefined;
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  };
  const listed = tryJson("ls", "--json");
  if (!listed?.sessions) return undefined;
  const blocks = [];
  for (const { session_id: session, label: sessionLabel } of listed.sessions) {
    const detail = tryJson("session", "inspect", session, "--json");
    for (const win of detail?.windows ?? []) {
      for (const layer of win.layers ?? []) {
        if (layer.kind !== "tiled") continue;
        for (const block of layer.blocks ?? []) {
          if (block.flavor && block.flavor !== "com.superlogical.terminal.shell") continue;
          const proc = tryJson("block", "call", "process", "-b", block.block_id, "-s", session, "-w", win.window_id);
          const cwd = proc?.foreground?.cwd ?? proc?.ancestors?.[0]?.cwd ?? block.cwd;
          blocks.push({
            kind: "rex",
            executable,
            server,
            session,
            sessionLabel: sessionLabel || session,
            window: win.window_id,
            windowLabel: win.label || win.window_id,
            lead: block.block_id,
            label: block.label ?? "",
            childPid: proc?.child?.pid,
            program: proc?.foreground?.name ?? proc?.child?.name ?? "",
            cwd,
          });
        }
      }
    }
  }
  return blocks;
}

function listTmuxPanes(executable, socket) {
  const baseArgs = socket ? ["-S", socket] : [];
  const env = cleanTerminalEnv();
  const raw = tryCommand(executable, [
    ...baseArgs, "list-panes", "-a",
    "-F", "#{socket_path}|#{session_id}|#{window_id}|#{pane_id}|#{pane_pid}|#{pane_current_path}|#{@fxcode_team}|#{pane_current_command}",
  ], { env });
  if (!raw) return undefined;
  const panes = [];
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    const [socketPath, session, window, lead, pidText, cwd, label, program] = line.split("|");
    panes.push({
      kind: "tmux",
      executable,
      socket: safeRealpath(socket || socketPath),
      session,
      window,
      windowLabel: window,
      lead,
      label: label ?? "",
      childPid: Number(pidText) || undefined,
      program: program ?? "",
      cwd,
    });
  }
  return panes;
}

function probeRex(ancestor, ancestorPids, root, filters) {
  const executable = findRexExecutable(ancestor?.executable);
  if (!executable) return { unavailable: "未找到 rex 可执行程序（不在 PATH，也没设 REX_BIN）" };
  const server = filters.server || ancestor?.server;
  const blocks = listRexShellBlocks(executable, server);
  if (!blocks) return { unavailable: "Rex 服务未运行或 API 不可达" };

  const scoped = blocks.filter((b) =>
    (!filters.expectedWindow || b.window === filters.expectedWindow)
    && (!filters.expectedLead || b.lead === filters.expectedLead));

  // 第 1 优先级：内核祖先进程 PID 精确匹配（不依赖环境变量、不可伪造）。
  if (ancestorPids.size > 0) {
    const exact = scoped.find((b) => b.childPid && ancestorPids.has(b.childPid));
    if (exact) return { exact: buildRexHost(executable, exact) };
  }

  // 第 2 优先级（仅进程树断开时兜底）：按当前项目工作空间筛出非成员块。
  const workspaceMatches = scoped.filter((b) => !b.label.startsWith("fxcode-") && inWorkspace(b.cwd, root));
  return { workspaceMatches };
}

function probeTmux(ancestor, ancestorPids, root, filters) {
  const executable = findExecutable("tmux");
  if (!executable) return { unavailable: "未找到 tmux 可执行程序（不在 PATH）" };

  // 第 1 优先级：内核祖先中有 tmux server，直接从其 socket 反查并按 pane_pid 精确匹配。
  if (ancestor?.serverPid && ancestorPids.size > 0) {
    const sockets = filters.socket
      ? [filters.socket]
      : [...findTmuxSocketsForPid(ancestor.serverPid), undefined];
    for (const socket of sockets) {
      const panes = listTmuxPanes(executable, socket);
      if (!panes) continue;
      const exact = panes.find((p) =>
        p.childPid && ancestorPids.has(p.childPid)
        && (!filters.expectedWindow || p.window === filters.expectedWindow)
        && (!filters.expectedLead || p.lead === filters.expectedLead));
      if (exact) return { exact: buildTmuxHost(executable, exact) };
    }
  }

  // 第 2 优先级（仅进程树断开时兜底）：查询指定 socket 或默认 tmux 服务，按工作空间筛出非成员窗格。
  const panes = listTmuxPanes(executable, filters.socket);
  if (!panes) return { unavailable: "tmux 服务未运行或不可达" };
  const workspaceMatches = panes.filter((p) =>
    !p.label.startsWith("fxcode-")
    && inWorkspace(p.cwd, root)
    && (!filters.expectedWindow || p.window === filters.expectedWindow)
    && (!filters.expectedLead || p.lead === filters.expectedLead));
  return { workspaceMatches };
}

function connectHost(options) {
  const { channel, window, lead, identity, server, socket } = options;
  requireValue(channel && window && lead, "直连终端缺少 --channel、--window 或 --lead");
  if (channel === "rex") {
    const executable = findRexExecutable();
    requireValue(executable, "未找到 rex 可执行程序");
    requireValue(identity, "Rex 直连缺少 --identity（session_id）");
    return buildRexHost(executable, { server, session: identity, window, lead });
  }
  if (channel === "tmux") {
    const executable = findExecutable("tmux");
    requireValue(executable, "未找到 tmux 可执行程序");
    return buildTmuxHost(executable, { socket: socket || identity, window, lead });
  }
  throw new Error(`不支持的通道：${channel}`);
}

function formatCandidate(c) {
  const label = c.windowLabel && c.windowLabel !== c.window ? `${c.windowLabel}(${c.window})` : c.window;
  return `${c.kind} 窗口=${label} 窗格=${c.lead} 程序=${c.program || "?"} 目录=${c.cwd || "?"}`;
}

/**
 * 终端识别（完全不依赖 TMUX / TMUX_PANE / REX_BLOCK / REX_SESSION 环境变量）：
 * 1. 先走内核祖先进程链（pid -> ppid）匹配最近的 tmux/rex 服务端与窗格/块 PID（防丢失、防伪造、防嵌套串台）。
 * 2. 若进程树断开（如外部守护进程），再走 API 工作空间（cwd）匹配非成员窗格，仅在唯一候选时锁定，多候选直接报错列清单。
 */
function terminal(root, options = {}) {
  const { preferred, expectedWindow, expectedLead, server, socket } = options;
  const chain = ancestorChain();
  const ancestorPids = new Set(chain.map((entry) => entry.pid));
  const ancestors = findMuxAncestors(chain);
  const filters = { expectedWindow, expectedLead, server, socket };

  const probes = [];
  if (!preferred || preferred === "rex") probes.push(["rex", () => probeRex(ancestors.rex, ancestorPids, root, filters), ancestors.rex?.depth ?? Infinity]);
  if (!preferred || preferred === "tmux") probes.push(["tmux", () => probeTmux(ancestors.tmux, ancestorPids, root, filters), ancestors.tmux?.depth ?? Infinity]);
  // 嵌套场景（如 Rex 里开 tmux）按进程树由近到远优先探测。
  probes.sort((a, b) => a[2] - b[2]);

  const unavailable = [];
  const workspaceCandidates = [];

  for (const [name, runProbe] of probes) {
    const result = runProbe();
    if (result.exact) return result.exact;
    if (result.unavailable) unavailable.push(`${name}：${result.unavailable}`);
    if (result.workspaceMatches?.length) workspaceCandidates.push(...result.workspaceMatches);
  }

  if (workspaceCandidates.length === 1) {
    const [only] = workspaceCandidates;
    return only.kind === "rex"
      ? buildRexHost(only.executable, only)
      : buildTmuxHost(only.executable, only);
  }

  if (workspaceCandidates.length > 1) {
    const summary = workspaceCandidates.map(formatCandidate).join("；");
    throw new Error(
      `当前进程不在终端进程树内，且工作空间命中多个候选窗格：${summary}。`
      + "无法自动猜测总管窗格，请用 --channel/--window/--lead 指定，或在目标 Rex/tmux 窗格内直接运行。",
    );
  }

  const reasons = unavailable.length ? `（${unavailable.join("；")}）` : "（未找到与当前进程或项目目录匹配的平铺窗格）";
  throw new Error(
    `终端检测失败：当前未定位到可用的 Rex 或 tmux 窗格${reasons}。`
    + "不手工搭窗。出路二选一：回组队询问改 subagent 通道；或请用户在 rex 或 tmux 会话中重开总管再派。",
  );
}

function dimensions(panes) {
  const width = Math.max(...panes.map((p) => p.x + p.width)) - Math.min(...panes.map((p) => p.x));
  const height = Math.max(...panes.map((p) => p.y + p.height)) - Math.min(...panes.map((p) => p.y));
  return { width, height };
}

function layout(panes, members, lead) {
  const { width, height } = dimensions(panes);
  const sides = width >= Math.ceil(memberWidth * 100 / memberShare) + 2 &&
    height >= Math.max(leadHeight, members * (memberHeight + 1));
  const stacked = height >= Math.ceil(memberHeight * 100 / memberShare) + 2 &&
    width >= Math.max(leadWidth, members * (memberWidth + 1));
  if (sides && stacked && panes.length > 1 && Math.abs(width - 3 * height) <= 5) {
    if (geometryMatches(panes, lead, true)) return { horizontal: true };
    if (geometryMatches(panes, lead, false)) return { horizontal: false };
  }
  if (sides && (width >= 3 * height || !stacked)) return { horizontal: true };
  if (stacked) return { horizontal: false };
}

function geometryMatches(panes, lead, horizontal) {
  const primary = panes.find(({ id }) => id === lead);
  const members = panes.filter(({ id }) => id !== lead);
  if (!primary || primary.width < leadWidth || primary.height < leadHeight) return false;
  const { width, height } = dimensions(panes);
  const expected = (100 - memberShare) * (horizontal ? width : height) / 100;
  if (Math.abs((horizontal ? primary.width : primary.height) - expected) > 2) return false;
  return members.every((member) => {
    const offset = horizontal ? member.x - primary.x - primary.width : member.y - primary.y - primary.height;
    const aligned = Math.abs(offset) <= 2;
    return aligned && member.width >= memberWidth && member.height >= memberHeight &&
      primary.width * primary.height > member.width * member.height;
  });
}

async function arrange(host, prefix, plan, panes = host.snapshot(prefix)) {
  const members = panes.filter(({ id }) => id !== host.lead).sort((a, b) => a.label.localeCompare(b.label));
  if (!members.length || geometryMatches(panes, host.lead, plan.horizontal)) return;
  host.move(members[0].id, host.lead, plan.horizontal, memberShare);
  for (let index = 1; index < members.length; index += 1) {
    const remaining = members.length - index + 1;
    host.move(members[index].id, members[index - 1].id, !plan.horizontal,
      Math.round(100 * (remaining - 1) / remaining));
  }
  host.resize(members[0].id, plan.horizontal, dimensions(panes));
  await delay(waitForSize);
  requireValue(geometryMatches(host.snapshot(prefix), host.lead, plan.horizontal), "布局核对失败");
}

function settings(host, root) {
  const key = createHash("sha256").update(JSON.stringify([host.identity, host.window, host.lead, root])).digest("hex");
  const directory = join(tmpdir(), `fxcode-team-${process.getuid?.() ?? "user"}`);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  return { prefix: `fxcode-${key.slice(0, 12)}-`, lock: join(directory, `${key}.lock`),
    watcher: join(directory, `${key}.watch`) };
}

function acquire(path) {
  try {
    writeFileSync(path, String(process.pid), { flag: "wx", mode: 0o600 });
    return () => unlinkSync(path);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    try {
      const owner = Number(readFileSync(path, "utf8"));
      if (owner > 0) process.kill(owner, 0);
    } catch (checkError) {
      if (checkError.code === "ENOENT") return acquire(path);
      if (checkError.code === "ESRCH") {
        try {
          unlinkSync(path);
        } catch (removeError) {
          if (removeError.code !== "ENOENT") throw removeError;
        }
        return acquire(path);
      }
      if (checkError.code !== "EPERM") throw checkError;
    }
  }
}

async function watch(host, state) {
  const release = acquire(state.watcher);
  if (!release) return;
  try {
    while (true) {
      await delay(2000);
      const unlock = acquire(state.lock);
      if (!unlock) continue;
      try {
        const panes = host.snapshot(state.prefix);
        if (!panes.some(({ id }) => id === host.lead) || panes.length < 2) return;
        const plan = layout(panes, panes.length - 1, host.lead);
        if (plan) await arrange(host, state.prefix, plan, panes);
      } catch (error) {
        if (error.code === "WINDOW_ZOOMED") continue;
        process.stderr.write(`布局监视停止。${error.message}\n`);
        return;
      } finally {
        unlock();
      }
    }
  } finally {
    release();
  }
}

function startWatcher(host, state) {
  const log = openSync(`${state.watcher}.log`, "a", 0o600);
  try {
    const watchArgs = [
      script, "watch",
      "--channel", host.kind,
      "--window", host.window,
      "--lead", host.lead,
      "--identity", host.identity,
      ...(host.server ? ["--server", host.server] : []),
      ...(host.socket ? ["--socket", host.socket] : []),
    ];
    const child = spawn(process.execPath, watchArgs,
      { detached: true, stdio: ["ignore", "ignore", log] });
    child.on("error", (error) => process.stderr.write(`布局监视启动失败：${error.code}\n`));
    child.unref();
  } finally {
    closeSync(log);
  }
}

async function runAgent(status, executable, args) {
  const env = { ...process.env };
  // Claude in a new pane starts its own session.
  if (basename(executable) === "claude") delete env.CLAUDECODE;
  const child = spawn(executable, args, { env, stdio: "inherit", shell: needsShell(executable) });
  const markFailed = () => {
    try {
      writeFileSync(status, "failed");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  };
  child.on("error", markFailed);
  child.on("exit", markFailed);
  // 存活探针：同一次等待里二选一定案——退出即 failed，满 1 秒仍存活才 ready。
  // 固定 sleep 后再查 exitCode 会与退出事件在事件循环里乱序，把已退出的程序误写成 ready。
  const exited = await new Promise((resolve) => {
    child.once("exit", () => resolve(true));
    setTimeout(() => resolve(false), 1000);
  });
  if (exited || child.exitCode !== null || child.signalCode !== null) markFailed();
  else if (child.pid) writeFileSync(status, "ready");
}

async function awaitAgent(status) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (existsSync(status)) return readFileSync(status, "utf8") === "ready";
    await delay(250);
  }
  return false;
}

/**
 * 等待新起成员窗格进入可输入状态，避免 TUI 仍在初始化时过早发卡导致消息丢失。
 * - 有输出时：等画面连续稳定 3 轮（约 750ms）即判定就绪；
 * - 无输出时（如无 TUI 的静默读 stdin 程序）：存活满 500ms 放行。
 */
async function awaitReady(host, pane) {
  const start = Date.now();
  let last = "";
  let stable = 0;
  let sawOutput = false;
  while (Date.now() - start < readyTimeoutMs) {
    if (!host.alive(pane)) return false;
    const screen = host.capture(pane).trim();
    if (screen.length > 0) {
      sawOutput = true;
      if (screen === last) {
        stable += 1;
        if (stable >= readyStableTicks) return true;
      } else {
        last = screen;
        stable = 0;
      }
    } else if (!sawOutput && Date.now() - start >= readySilentGraceMs) {
      return true;
    }
    await delay(readyPollMs);
  }
  return false;
}

// dev-team.md 第 3 节：现有成员从终端快照读取（存活窗格即成员），不登记角色清单文件。
function list(root, options) {
  const host = terminal(root, options);
  const state = settings(host, root);
  const rows = host.snapshot(state.prefix).filter(({ id }) => id !== host.lead)
    .sort((a, b) => a.label.localeCompare(b.label));
  if (rows.length === 0) {
    process.stdout.write("当前窗口没有成员窗格。按 dev-team.md 4.1 组队派工\n");
    return;
  }
  process.stdout.write("| 会话 | 程序 | 模型 | 思考级别 | 状态 | 角色 | 尺寸(列x行) |\n|---|---|---|---|---|---|---|\n");
  for (const row of rows) {
    const size = `${Math.round(row.width)}x${Math.round(row.height)}`;
    const previous = readLabel(row.label, state.prefix);
    const member = previous?.member ?? row.label.slice(state.prefix.length).split(bindSeparator)[0];
    const status = host.alive(row.id) ? memberStatus(root, previous) : "已退出";
    process.stdout.write(`| ${member} | ${previous?.agent ?? "?"} | ${previous ? decodeModel(previous.model) : "?"} `
      + `| ${previous?.thinking ?? "?"} | ${status} | ${previous?.role ?? "—"} | ${size} |\n`);
  }
}

function cardPath(root, input) {
  requireValue(input && !isAbsolute(input), "必须提供项目内的任务卡路径");
  let card;
  try {
    card = realpathSync(join(root, input));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    throw new Error("任务卡不存在");
  }
  const name = relative(root, card);
  requireValue(statSync(card).isFile() && name.startsWith(`.fxcode${sep}cards${sep}`) && name.endsWith(".md") && !/[\r\n|]/.test(name),
    "任务卡必须在 .fxcode/cards/ 中");
  return name;
}

// 角色简称映射，双向。标签只放两字简称，不用 URI 编码。
const roleShorts = { "总管": "总管", "领域专家": "领域", "系统架构师": "架构", "后端开发": "后端", "前端开发": "前端", "端到端测试": "测试", "知识管理": "知识" };
const shortRoles = Object.fromEntries(Object.entries(roleShorts).map(([full, short]) => [short, full]));
const roleToShort = (role) => roleShorts[role] ?? role;
const roleFromShort = (short) => shortRoles[short] ?? short;

// 短标记：a<程序码>t<思考码>，紧凑存程序与思考级别。模型不存标签。
const agentCodes = { claude: "c", codex: "x", grok: "g", pi: "p", agy: "a", opencode: "o" };
const codeAgents = Object.fromEntries(Object.entries(agentCodes).map(([name, code]) => [code, name]));
const thinkingCodes = { low: "l", medium: "m", high: "h", xhigh: "x", max: "M", none: "n", minimal: "i", ultra: "u", persistent: "P", off: "o" };
const codeThinkings = Object.fromEntries(Object.entries(thinkingCodes).map(([name, code]) => [code, name]));
const shortMark = (agent, thinking) => `a${agentCodes[agent] ?? "?"}t${thinking ? (thinkingCodes[thinking] ?? "?") : "-"}`;

// 标签 = <成员编号>/<任务标题>/<角色简称>/<短标记>。标题与角色未派工时写 待指定。
// 旧格式：<成员>:<程序>:<模型>:<思考>[:...]，兼容已有窗口，不丢绑定。
function readLabel(label, prefix) {
  if (!label?.startsWith(prefix)) return undefined;
  const body = label.slice(prefix.length);
  const colonParts = body.split(":");
  if (colonParts.length >= 4 && agents.includes(colonParts[1])) {
    const [member, agent, model, thinking, status, card, baseline, shortRole] = colonParts;
    const binding = { member, agent, model, thinking, status, role: shortRole ? roleFromShort(shortRole) : undefined };
    if (status === "task" && card && baseline) {
      binding.card = card;
      binding.baseline = baseline;
    }
    return binding;
  }
  const [member, task, shortRole, mark, cardCode] = body.split("/");
  if (!member || !task || !shortRole || !mark) return undefined;
  const m = /^a(.?)t(.?)$/.exec(mark);
  if (!m) return undefined;
  const agent = codeAgents[m[1]];
  if (!agent) return undefined;
  const thinking = m[2] === "-" ? undefined : codeThinkings[m[2]];
  return {
    member, agent, model: "?", thinking: thinking ?? "?",
    status: task === "待指定" ? "idle" : "task",
    role: shortRole === "待指定" ? undefined : roleFromShort(shortRole),
    task: task === "待指定" ? undefined : task,
    cardCode,
  };
}

function memberPane(panes, prefix, member) {
  const label = prefix + member;
  return panes.find((pane) => pane.label === label || pane.label?.startsWith(label + "/") || pane.label?.startsWith(label + ":"));
}

function reportVersion(root, card) {
  const report = resolve(root, card.replace(/\.md$/, "-report.md"));
  try {
    const resolved = realpathSync(report);
    requireValue(resolved.startsWith(join(root, ".fxcode", "cards") + sep), "任务报告应在项目的 .fxcode/cards/ 中");
    const stat = statSync(resolved, { bigint: true });
    requireValue(stat.isFile(), "任务报告应为文件");
    return { report: resolved, version: [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(".") };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { version: "none" };
  }
}

// 状态从报告实时读。新标签不带卡路径时，扫所有 *-report.md，按标题匹配。
function reportByCardCode(root, cardCode) {
  if (!cardCode || cardCode === "-") return undefined;
  let names;
  try {
    names = readdirSync(join(root, ".fxcode", "cards")).filter((name) => name.endsWith("-report.md"));
  } catch {
    return undefined;
  }
  for (const name of names) {
    if (!basename(name, "-report.md").startsWith(cardCode)) continue;
    try {
      return readFileSync(join(root, ".fxcode", "cards", name), "utf8").trimEnd().split(/\r?\n/).at(-1);
    } catch {
      continue;
    }
  }
  return undefined;
}

function memberStatus(root, binding) {
  if (!binding) return "待核实";
  // 旧格式标签缺少完整任务状态时待核实。
  if (!binding.task && !binding.card && binding.status !== "idle") return "待核实";
  if (!binding.task) return "空闲";
  if (binding.card) {
    const { report, version } = reportVersion(root, binding.card);
    if (!report || version === binding.baseline) return "执行中";
    return /^(done|blocked):\s*\S/.test(readFileSync(report, "utf8").trimEnd().split(/\r?\n/).at(-1)) ? "空闲" : "执行中";
  }
  const last = reportByCardCode(root, binding.cardCode);
  return last && /^(done|blocked):\s*\S/.test(last) ? "空闲" : "执行中";
}

function newLabel(member, task, role, agent, thinking, card) {
  const cardCode = card ? basename(card, ".md").slice(0, 12) : "-";
  return [member, task, role, shortMark(agent, thinking), cardCode].join("/");
}

/** Build the program's own process-scoped thinking switch. */
function programArgs(name, model, thinking) {
  // 成员无人值守执行任务卡，统一按各程序的最大权限标志启动，否则停在确认提示。
  const approvals = {
    claude: ["--dangerously-skip-permissions"],
    codex: ["--dangerously-bypass-approvals-and-sandbox"],
    grok: ["--always-approve"],
    pi: ["--approve"],
    agy: ["--dangerously-skip-permissions"],
    opencode: ["--auto"],
  };
  let args = [...(approvals[name] ?? [])];
  if (model) args = [...args, "--model", model];
  if (!thinking) return args;
  switch (name) {
    case "claude":
      return [...args, "--effort", thinking];
    case "codex":
      return [...args, "-c", `model_reasoning_effort="${thinking}"`];
    case "grok":
      return [...args, "--reasoning-effort", thinking];
    case "pi":
      return [...args, "--thinking", thinking];
    case "agy":
      return [...args, "--effort", thinking];
    default:
      // OpenCode's interactive interface has no thinking switch.
      throw new Error(`${name} 没有命令行思考级别参数`);
  }
}

/** 启动成员并核对可输入状态。启动过程不接触任务卡。 */
async function startMember(host, state, root, options) {
  const { member, agent, model, thinking } = options;
  requireValue(member && memberToken.test(member), "必须提供 --member（成员编号不能含冒号）");
  requireValue(!["feature", "stage", "role", "card"].some((key) => options[key] !== undefined),
    "start 只启动成员。请用 dispatch 指定角色和任务卡");
  for (const option of ["model", "codex-model", "grok-model", "pi-model", "agy-model"]) {
    requireValue(!options[option] || modelName.test(options[option]), "模型名格式无效");
  }
  requireValue(!options["opencode-model"] && !(agent === "opencode" && model),
    "OpenCode 的交互界面不接受命令行模型参数。请在 OpenCode 内选择模型");
  requireValue(!thinking || thinkingName.test(thinking), "思考级别格式无效");
  requireValue(!agent || agents.includes(agent), `--agent 只接受 ${agents.join("、")}`);
  let waiting = false;
  while (true) {
    // 布局监视进程每次巡检会短暂持锁。未指定 --wait 时先有限重试，避免把巡检误判为窗口空间不足。
    let unlock = acquire(state.lock);
    for (let attempt = 0; !unlock && !options.wait && attempt < 10; attempt++) {
      await delay(200);
      unlock = acquire(state.lock);
    }
    if (unlock) {
      try {
        let panes = host.snapshot(state.prefix);
        requireValue(panes.some(({ id }) => id === host.lead), "总管窗格已离开原窗口");
        const existing = memberPane(panes, state.prefix, member);
        if (existing && host.alive(existing.id)) {
          const binding = readLabel(existing.label, state.prefix);
          requireValue(binding, "该成员窗格没有程序绑定。请用新的成员编号");
          requireValue(!agent || agent === binding.agent, "该成员已绑定其他程序。请使用新的成员编号");
          requireValue(!thinking || binding.thinking === "?" || thinking === binding.thinking,
            "该成员的思考级别与本次派工不同。请使用新的成员编号");
          process.stdout.write(`已有成员 ${member} ${host.kind} ${binding.agent} ${memberStatus(root, binding)}\n`);
          return;
        }
        if (existing) {
          host.close(existing.id);
          panes = host.snapshot(state.prefix);
        }
        const plan = layout(panes, panes.length, host.lead);
        if (plan) {
          await launchMember(host, state, root, panes, plan, options);
          return;
        }
      } finally {
        unlock();
      }
    }
    requireValue(options.wait, "窗口空间不足或正在调整。使用 --wait 排队");
    if (!waiting) process.stderr.write("等待窗口空间或当前操作完成。\n");
    waiting = true;
    await delay(2000);
  }
}

async function launchMember(host, state, root, panes, plan, options) {
  const { member, agent, model, thinking } = options;
  const executables = new Map(agents.map((name) => [name, findExecutable(name)]));
  const available = agents.filter((name) => executables.get(name));
  requireValue(available.length > 0, "没有可用的成员程序。请安装 claude、codex、grok、pi、agy 或 opencode");
  requireValue(agent || available.length === 1, `可用程序有 ${available.join("、")}。请用 --agent 指定成员程序`);
  const selected = agent ?? available[0];
  const executable = executables.get(selected);
  requireValue(executable, `指定的程序 ${selected} 不在 PATH 中`);
  const selectedModel = options[`${selected}-model`] ?? model;
  if (selected === "claude") requireValue(selectedModel, "Claude Code 缺少模型名。请提供 --model");
  if (selected === "opencode") {
    requireValue(!selectedModel, "OpenCode 的交互界面不接受命令行模型参数。请在 OpenCode 内选择模型");
    requireValue(!thinking, "OpenCode 的交互界面不接受命令行思考级别。请在该程序内切换模型");
  } else if (thinking) {
    requireValue(thinkingLevels[selected].includes(thinking),
      `${selected} 不支持思考级别 ${thinking}。可选：${thinkingLevels[selected].join("、")}`);
  }
  const scratch = mkdtempSync(join(tmpdir(), "fxcode-agent-"));
  const status = join(scratch, selected);
  let pane;
  let ready = false;
  try {
    const startLabel = state.prefix + newLabel(member, "待指定", "待指定", selected, thinking, undefined);
    pane = host.create(host.lead, plan.horizontal, memberShare, startLabel, root,
      [process.execPath, script, "run-agent", status, executable, ...programArgs(selected, selectedModel, thinking)]);
    requireValue(await awaitAgent(status), `成员程序不可用。${selected}:启动失败`);
    await arrange(host, state.prefix, plan);
    requireValue(await awaitReady(host, pane) && host.alive(pane), `${selected} 未就绪或已退出`);
    host.label(pane, startLabel);
    ready = true;
    startWatcher(host, state);
    process.stdout.write(`成员就绪 ${member} ${host.kind} ${selected} 空闲\n`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
    if (pane && !ready && host.snapshot(state.prefix).some(({ id }) => id === pane)) {
      host.close(pane);
      const previousLayout = layout(panes, panes.length - 1, host.lead);
      if (previousLayout && panes.length > 1) await arrange(host, state.prefix, previousLayout);
    }
  }
}

/** 首卡和后续卡使用同一入口。派工期间用窗口锁保护成员占用。 */
async function dispatch(host, state, root, options) {
  const { role, member, title } = options;
  requireValue(role && token.test(role) && member && memberToken.test(member),
    "必须提供 --role 和 --member（成员编号不能含冒号）");
  requireValue(title && [...title].length <= 6, "必须提供 --title，任务标题不超过 6 个字");
  requireValue(!Object.keys(options).some((key) => key === "agent" || key === "thinking" || key.includes("model")),
    "dispatch 沿用成员程序绑定。请用 start 选择程序、模型和思考级别");
  const card = cardPath(root, options.card);
  const release = acquire(state.lock);
  requireValue(release, "当前窗口正在组队、派工或调整布局，请稍后重试");
  try {
    const panes = host.snapshot(state.prefix);
    const target = memberPane(panes, state.prefix, member);
    requireValue(target && host.alive(target.id), `成员 ${member} 尚未启动或已退出。请先运行 start`);
    const binding = readLabel(target.label, state.prefix);
    requireValue(binding && memberStatus(root, binding) !== "待核实", "成员状态待核实。请用 start 启动新的成员编号");
    requireValue(memberStatus(root, binding) === "空闲", `成员 ${member} 执行中，等待本轮回报`);
    // 成员不绑定角色：角色由本卡指定，标签角色段随派工更新。程序绑定仍沿用启动时的选择。
    host.label(target.id, state.prefix + newLabel(member, title, roleToShort(role), binding.agent, binding.thinking === "?" ? undefined : binding.thinking, card));
    // 先占用再发送，终端在交接中断线时保留在途状态，以免重试造成双派。
    try {
      await host.send(target.id, `请读取并执行任务卡 ${card}。本卡角色：${role}`);
    } catch (error) {
      throw new Error(`交卡结果待核实。请核对成员 ${member} 的终端或本轮报告：${error.message}`);
    }
    process.stdout.write(`已交卡 ${member} ${host.kind} ${binding.agent}\n`);
  } finally {
    release();
  }
}

async function main() {
  const [action, ...args] = process.argv.slice(2);
  if (action === "run-agent") return runAgent(args[0], args[1], args.slice(2));
  if (action === "--help") {
    process.stdout.write("用法：node .fxcode/team-terminal.mjs <命令> [--channel rex|tmux] [--window ID] [--lead ID]\n"
      + "  detect | list\n"
      + "  start --member ID [--agent AGENT] [--model MODEL] [--thinking LEVEL] [--wait]\n"
      + "  dispatch --role ROLE --member ID --title 标题 --card PATH\n");
    return;
  }
  requireValue(["detect", "list", "start", "dispatch", "watch"].includes(action), "请使用 detect、list、start、dispatch 或 --help");
  const strings = [
    "feature", "stage", "role", "member", "model", "thinking", "card", "agent", "title",
    "channel", "window", "lead", "identity", "server", "socket",
    "codex-model", "grok-model", "pi-model", "agy-model", "opencode-model",
  ];
  const { values } = parseArgs({ args, options: {
    ...Object.fromEntries(strings.map((name) => [name, { type: "string" }])),
    wait: { type: "boolean" },
  } });
  const root = realpathSync(process.cwd());
  const locateOptions = {
    preferred: values.channel,
    expectedWindow: values.window,
    expectedLead: values.lead,
    server: values.server,
    socket: values.socket,
  };
  if (action === "detect") {
    process.stdout.write(`${terminal(root, locateOptions).kind}\n`);
    return;
  }
  if (action === "list") return list(root, locateOptions);
  const host = action === "watch" && values.channel && values.window && values.lead
    ? connectHost(values)
    : terminal(root, locateOptions);
  const state = settings(host, root);
  if (action === "watch") return watch(host, state);
  if (action === "start") return startMember(host, state, root, values);
  return dispatch(host, state, root, values);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
