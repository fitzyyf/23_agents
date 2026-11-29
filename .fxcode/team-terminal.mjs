import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  accessSync, appendFileSync, closeSync, constants, existsSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, realpathSync, rmSync, statSync, unlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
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
const token = /^[\p{L}\p{N}][\p{L}\p{N}._:-]*$/u;
const modelName = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]*$/;
const thinkingName = /^[a-z][a-z0-9-]*$/;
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

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function requireUnzoomed(zoomed) {
  if (zoomed) throw Object.assign(new Error("请先取消窗格缩放"), { code: "WINDOW_ZOOMED" });
}

function findExecutable(name) {
  const paths = (process.env.PATH ?? "").split(delimiter).filter(Boolean);
  for (const directory of paths) {
    try {
      const path = resolve(directory, name);
      if (!statSync(path).isFile()) continue;
      accessSync(path, constants.X_OK);
      return path;
    } catch (error) {
      if (!["ENOENT", "ENOTDIR", "EACCES"].includes(error.code)) throw error;
    }
  }
}

function command(program, args) {
  const result = spawnSync(program, args, { encoding: "utf8", timeout: 5000 });
  requireValue(result.status === 0, `${basename(program)} ${args[0]} 失败（${result.error?.code ?? result.status ?? "中断"}）`);
  return result.stdout.trim();
}

function rexLeaves(layout) {
  if (layout.block_id) return [{ id: layout.block_id, rect: layout.rect }];
  const { before, after } = layout.split;
  return [...rexLeaves(before), ...rexLeaves(after)];
}

// Rex 终端 App 创建的 shell 块只注入 REX_BLOCK，不注入 REX_SESSION。
// session 从 REX_BLOCK 反查（block inspect 返回 session_id），不把检测卡死在环境变量上。
function rexTerminal() {
  const { REX_SESSION: givenSession, REX_BLOCK: lead } = process.env;
  const executable = findExecutable("rex") ?? process.env.REX_BIN;
  const missing = [
    !lead && "REX_BLOCK（当前 shell 块不在 Rex 会话中）",
    !executable && "rex 可执行程序（不在 PATH，也没设 REX_BIN）",
  ].filter(Boolean);
  if (missing.length) {
    throw new Error(
      `Rex 检测失败：缺少 ${missing.join(" 和 ")}。`
      + "不手工搭窗。出路二选一：回组队询问改 subagent 通道；或请用户在 rex 或 tmux 会话中重开总管再派。",
    );
  }
  const run = (...args) => command(executable, ["--autostart=false", ...args]);
  const json = (...args) => JSON.parse(run(...args));
  // 空字符串与未设置同样视为缺失（|| 而非 ??）。
  const session = givenSession
    || json("block", "inspect", lead, "--json").session_id;
  if (!session) {
    throw new Error(
      `Rex 检测失败：REX_SESSION 缺失且无法从 ${lead} 反查 session。`
      + "不手工搭窗。出路二选一：回组队询问改 subagent 通道；或请用户在 rex 或 tmux 会话中重开总管再派。",
    );
  }
  const scoped = ["-s", session];
  const initial = json("block", "inspect", lead, ...scoped, "--json");
  const window = initial.block?.window_id;
  requireValue(window, "Rex 无法识别总管所在窗口");
  const scope = [...scoped, "-w", window];
  return {
    kind: "rex", lead, window, identity: session,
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
    async send(id, prompt) {
      run("send-key", ...scope, "-b", id, "ctrl+u");
      run("send", ...scope, "-b", id, prompt);
      await delay(submitDelay);
      run("send-key", ...scope, "-b", id, "enter");
    },
    close(id) { run("block", "close", id, ...scope); },
  };
}

function tmuxTerminal() {
  const { TMUX: socket, TMUX_PANE: lead } = process.env;
  const executable = findExecutable("tmux");
  const missing = [
    !socket && "TMUX（当前 shell 不在 tmux 会话中）",
    !lead && "TMUX_PANE",
    !executable && "tmux 可执行程序（不在 PATH）",
  ].filter(Boolean);
  if (missing.length) {
    throw new Error(
      `tmux 检测失败：缺少 ${missing.join(" 和 ")}。`
      + "不手工搭窗。出路二选一：回组队询问改 subagent 通道；或请用户在 rex 或 tmux 会话中重开总管再派。",
    );
  }
  const run = (...args) => command(executable, args);
  const window = run("display-message", "-p", "-t", lead, "#{window_id}");
  requireValue(window, "tmux 无法识别总管所在窗口");
  return {
    kind: "tmux", lead, window, identity: socket,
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
    async send(id, prompt) {
      const buffer = `fxcode-${id}`;
      run("send-keys", "-t", id, "C-u");
      // tmux adds bracketed-paste markers only when the member program requested them.
      run("set-buffer", "-b", buffer, "--", prompt);
      run("paste-buffer", "-p", "-d", "-b", buffer, "-t", id);
      await delay(submitDelay);
      run("send-keys", "-t", id, "Enter");
    },
    close(id) { run("kill-pane", "-t", id); },
  };
}

function terminal(preferred, expectedWindow) {
  const detected = [];
  for (const [name, detect] of [["rex", rexTerminal], ["tmux", tmuxTerminal]]) {
    if (preferred && preferred !== name) continue;
    try {
      const candidate = detect();
      if (candidate && (!expectedWindow || candidate.window === expectedWindow)) return candidate;
    } catch (error) {
      detected.push(error.message);
    }
  }
  throw new Error(detected.join("。") || "当前会话没有可用的 Rex 或 tmux 窗格");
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
    const child = spawn(process.execPath, [script, "watch", "--channel", host.kind, "--window", host.window],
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
  const child = spawn(executable, args, { env, stdio: "inherit" });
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

// dev-team.md 第 3 节：成员派工状态由本命令从 board.log 生成，不登记角色清单文件。
// 每个「角色+会话」取最新事件定状态：dispatch=已派工，done=空闲，blocked=阻塞。行序即时间序。
function board(root) {
  const path = join(root, ".fxcode", "board.log");
  requireValue(existsSync(path), "缺少 .fxcode/board.log。按 dev-team.md 第 4 节派工");
  const states = { dispatch: "已派工", done: "空闲", blocked: "阻塞" };
  const rows = new Map();
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const event = line.split(" | ");
    if (!states[event[1]]) continue;
    rows.set(`${event[4]} ${event[5]}`, { role: event[4], member: event[5],
      feature: event[2], stage: event[3], state: states[event[1]], time: event[0] });
  }
  process.stdout.write("| 角色 | 会话 | 功能 | 阶段 | 派工状态 | 最后事件时间 |\n|---|---|---|---|---|---|\n");
  for (const row of rows.values()) {
    process.stdout.write(`| ${row.role} | ${row.member} | ${row.feature} | ${row.stage} | ${row.state} | ${row.time} |\n`);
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

function previousAssignment(board, role, member) {
  if (!existsSync(board)) return;
  const events = readFileSync(board, "utf8").split("\n").map((line) => line.split(" | "))
    .filter((event) => event[4] === role && event[5] === member);
  const latest = events.at(-1);
  if (latest?.[1] !== "done") return;
  const dispatch = events.findLast((event) => event[1] === "dispatch");
  if (!dispatch) return;
  const fields = (dispatch[6] ?? "").split(" ");
  const [verified, backend, agent, model, pane] = fields;
  // Records written before the thinking field end after the card name.
  const level = fields.slice(6).find((field) => field.startsWith("thinking="));
  if (verified === "terminal-verified" && agents.includes(agent)) {
    return { backend, agent, model, pane, thinking: level?.slice("thinking=".length) ?? "默认" };
  }
}

/** Build the program's own process-scoped thinking switch. */
function programArgs(name, model, thinking) {
  // Grok 成员无人值守执行任务卡，必须自动批准工具执行，否则停在确认提示。
  let args = name === "grok" ? ["--always-approve"] : [];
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

async function dispatch(host, state, root, options) {
  const { feature, stage, role, member, model, card: input, agent } = options;
  requireValue([feature, stage, role, member].every((value) => value && token.test(value)),
    "必须提供 --feature、--stage、--role 和 --member");
  for (const option of ["model", "codex-model", "grok-model", "pi-model", "agy-model"]) {
    requireValue(!options[option] || modelName.test(options[option]), "模型名格式无效");
  }
  requireValue(!options["opencode-model"],
    "OpenCode 的交互界面不接受命令行模型参数。请在 OpenCode 内选择模型");
  requireValue(!options.thinking || thinkingName.test(options.thinking), "思考级别格式无效");
  requireValue(!agent || agents.includes(agent), `--agent 只接受 ${agents.join("、")}`);
  const card = cardPath(root, input);
  const board = join(root, ".fxcode", "board.log");
  const executable = new Map(agents.map((name) => [name, findExecutable(name)]));
  const available = agents.filter((name) => executable.get(name));
  requireValue(available.length > 0, "没有可用的成员程序。请安装 claude、codex、grok、pi、agy 或 opencode");
  requireValue(agent || available.length === 1,
    `可用程序有 ${available.join("、")}。请用 --agent 指定成员程序`);
  const selected = agent ?? available[0];
  requireValue(executable.get(selected), `指定的程序 ${selected} 不在 PATH 中`);
  if (selected === "claude") requireValue(model, "Claude Code 缺少模型名。请提供 --model");
  const modelFor = (name) => name === "claude" ? model : options[`${name}-model`];
  const thinking = options.thinking;
  requireValue(selected !== "opencode" || !thinking,
    "OpenCode 的交互界面不接受命令行思考级别。请在该程序内切换模型");
  const label = state.prefix + member;
  let unlock;
  let panes;
  let plan;
  let existing;
  let waiting = false;
  while (true) {
    unlock = acquire(state.lock);
    if (unlock) {
      try {
        panes = host.snapshot(state.prefix);
        requireValue(panes.some(({ id }) => id === host.lead), "总管窗格已离开原窗口");
        existing = panes.find((pane) => pane.label === label);
        plan = layout(panes, panes.length - Number(Boolean(existing)), host.lead);
        if (plan) break;
      } catch (error) {
        unlock();
        throw error;
      }
      unlock();
    }
    requireValue(options.wait, "窗口空间不足或正在调整。使用 --wait 排队");
    if (!waiting) process.stderr.write("等待窗口空间或当前派工完成。\n");
    waiting = true;
    await delay(2000);
  }
  try {
    let handedOff = false;
    const handOff = async (pane, name, selectedModel, failures = []) => {
      const placed = host.snapshot(state.prefix);
      requireValue(placed.some(({ id }) => id === pane) && geometryMatches(placed, host.lead, plan.horizontal),
        "成员窗格归属或布局核对失败");
      requireValue(host.alive(pane), `${name} 在交卡前退出`);
      await host.send(pane, `请读取并执行任务卡 ${card}`);
      handedOff = true;
      const details = ["terminal-verified", host.kind, name, selectedModel ?? "默认模型", pane, card,
        `thinking=${thinking ?? "默认"}`, ...failures].join(" ");
      appendFileSync(board, `${new Date().toISOString()} | dispatch | ${feature} | ${stage} | ${role} | ${member} | ${details}\n`);
    };
    if (existing) {
      const previous = previousAssignment(board, role, member);
      requireValue(previous?.backend === host.kind && previous.pane === existing.id, "该成员没有已完成的终端派工记录");
      requireValue(!agent || agent === previous.agent, "该成员已绑定其他程序。请使用新的成员编号");
      requireValue(previous.model === (modelFor(previous.agent) ?? "默认模型"),
        "该成员的模型与本次派工不同。请使用新的成员编号");
      requireValue(previous.thinking === (thinking ?? "默认"),
        "该成员的思考级别与本次派工不同。请使用新的成员编号");
      await arrange(host, state.prefix, plan);
      await handOff(existing.id, previous.agent, modelFor(previous.agent));
      startWatcher(host, state);
      process.stdout.write(`已交卡 ${member} ${host.kind} ${previous.agent}\n`);
      return;
    }
    if (thinking) {
      requireValue(thinkingLevels[selected].includes(thinking),
        `${selected} 不支持思考级别 ${thinking}。可选：${thinkingLevels[selected].join("、")}`);
    }
    const scratch = mkdtempSync(join(tmpdir(), "fxcode-agent-"));
    const failures = [];
    try {
      for (const name of [selected]) {
        const exe = executable.get(name);
        if (!exe) {
          failures.push(`${name}:不可用`);
          continue;
        }
        const selectedModel = modelFor(name);
        const status = join(scratch, name);
        const args = [process.execPath, script, "run-agent", status, exe,
          ...programArgs(name, selectedModel, thinking)];
        const pane = host.create(host.lead, plan.horizontal, memberShare, label, root, args);
        try {
          if (!await awaitAgent(status)) {
            failures.push(`${name}:启动失败`);
            continue;
          }
          await arrange(host, state.prefix, plan);
          if (readFileSync(status, "utf8") !== "ready" || !host.alive(pane)) {
            failures.push(`${name}:交卡前退出`);
            continue;
          }
          await handOff(pane, name, selectedModel, failures);
          startWatcher(host, state);
          process.stdout.write(`已交卡 ${member} ${host.kind} ${name}\n`);
          return;
        } finally {
          if (!handedOff && host.snapshot(state.prefix).some(({ id }) => id === pane)) {
            host.close(pane);
            const previousLayout = layout(panes, panes.length - 1, host.lead);
            if (previousLayout && panes.length > 1) await arrange(host, state.prefix, previousLayout);
          }
        }
      }
      throw new Error(`成员程序不可用。${failures.join("，")}`);
    } finally {
      // A running member needs the directory until it has reported its launch.
      rmSync(scratch, { recursive: true, force: true });
    }
  } finally {
    unlock();
  }
}

async function main() {
  const [action, ...args] = process.argv.slice(2);
  if (action === "run-agent") return runAgent(args[0], args[1], args.slice(2));
  if (action === "detect") {
    process.stdout.write(`${terminal().kind}\n`);
    return;
  }
  if (action === "board") return board(realpathSync(process.cwd()));
  if (action === "--help") {
    process.stdout.write("用法：node .fxcode/team-terminal.mjs board 或 detect 或 dispatch --feature ID --stage p6 --role ROLE --member ID --card PATH [--agent AGENT] [--model MODEL] [--codex-model MODEL] [--grok-model MODEL] [--pi-model MODEL] [--agy-model MODEL] [--thinking LEVEL] [--wait]\n");
    return;
  }
  requireValue(["dispatch", "watch"].includes(action), "请使用 dispatch 或 --help");
  const strings = ["feature", "stage", "role", "member", "model", "thinking", "card", "agent", "channel",
    "window", "codex-model", "grok-model", "pi-model", "agy-model", "opencode-model"];
  const { values } = parseArgs({ args, options: {
    ...Object.fromEntries(strings.map((name) => [name, { type: "string" }])),
    wait: { type: "boolean" },
  } });
  const root = realpathSync(process.cwd());
  const host = terminal(values.channel, values.window);
  const state = settings(host, root);
  return action === "watch" ? watch(host, state) : dispatch(host, state, root, values);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
