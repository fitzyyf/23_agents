import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../orchestrator/team-terminal.mjs", import.meta.url));
const hasTmux = spawnSync("tmux", ["-V"]).status === 0;

test("tmux dispatch verifies the window, applies the model and reflows on resize", { skip: !hasTmux, timeout: 30_000 }, async (context) => {
  const root = mkdtempSync(join(tmpdir(), "team-"));
  const socket = join(root, "s");
  const options = { cwd: root, encoding: "utf8", timeout: 10000 };
  const tmux = (...args) => {
    const result = spawnSync("tmux", ["-S", socket, "-f", "/dev/null", ...args], options);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  context.after(() => {
    spawnSync("tmux", ["-S", socket, "kill-server"], options);
    rmSync(root, { recursive: true, force: true });
  });
  mkdirSync(join(root, ".fxcode", "cards"), { recursive: true });
  writeFileSync(join(root, ".fxcode", "cards", "task.md"), "# Fixture");
  const bin = join(root, "bin");
  mkdirSync(bin);
  symlinkSync(spawnSync("which", ["tmux"], { encoding: "utf8" }).stdout.trim(), join(bin, "tmux"));
  writeFileSync(join(bin, "claude"),
    `#!/bin/sh
if [ "$2" = failed-model ]; then exit 1; fi
printf 'argv claude %s\\n' "$*" >> .fxcode/received
while IFS= read -r line; do printf '%s\\n' "$line" >> .fxcode/received; done
`, { mode: 0o755 });
  writeFileSync(join(bin, "codex"),
    `#!/bin/sh
printf 'argv codex %s\\n' "$*" >> .fxcode/received
while IFS= read -r line; do printf '%s\\n' "$line" >> .fxcode/received; done
`, { mode: 0o755 });
  writeFileSync(join(bin, "opencode"),
    `#!/bin/sh
printf 'argv opencode %s\\n' "$*" >> .fxcode/received
while IFS= read -r line; do printf '%s\\n' "$line" >> .fxcode/received; done
`, { mode: 0o755 });
  writeFileSync(join(bin, "agy"),
    `#!/bin/sh
printf 'argv agy %s\\n' "$*" >> .fxcode/received
while IFS= read -r line; do printf '%s\\n' "$line" >> .fxcode/received; done
`, { mode: 0o755 });

  const lead = tmux("new-session", "-d", "-x", "160", "-y", "45", "-P", "-F", "#{pane_id}", "sleep 60");
  const env = { ...process.env, TMUX: `${socket},0,0`, TMUX_PANE: lead,
    PATH: [bin, "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(delimiter) };
  delete env.REX_BLOCK;
  const board = join(root, ".fxcode", "board.log");
  const card = ".fxcode/cards/task.md";
  const dispatchArgs = (member, ...args) => [script, "dispatch", "--feature", "F-001", "--stage", "p6",
    "--role", "后端开发", "--member", member, "--card", card, ...args];
  const dispatch = (...args) => spawnSync(process.execPath, dispatchArgs(...args), { ...options, env });
  const panes = () => tmux("list-panes", "-t", lead,
    "-F", "#{pane_id} #{window_id} #{pane_width} #{pane_height} #{pane_top} #{pane_active}")
    .split("\n").map((row) => row.split(" "));

  const missing = dispatch("后端开发-001", "--agent", "claude");
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /缺少模型名/);
  assert.equal(panes().length, 1);
  assert.equal(existsSync(board), false);

  const ambiguous = dispatch("后端开发-001");
  assert.equal(ambiguous.status, 1);
  assert.match(ambiguous.stderr, /请用 --agent 指定成员程序/);
  assert.equal(panes().length, 1);

  const absent = dispatch("后端开发-001", "--agent", "pi", "--model", "chosen-model");
  assert.equal(absent.status, 1);
  assert.match(absent.stderr, /指定的程序 pi 不在 PATH 中/);
  assert.equal(panes().length, 1);

  const unknownLevel = dispatch("后端开发-001", "--agent", "claude", "--model", "chosen-model", "--thinking", "extreme");
  assert.equal(unknownLevel.status, 1);
  assert.match(unknownLevel.stderr, /claude 不支持思考级别 extreme。可选：low、medium、high、xhigh、max/);
  assert.equal(panes().length, 1);

  const first = dispatch("后端开发-001", "--agent", "claude", "--model", "chosen-model", "--thinking", "low");
  assert.equal(first.status, 0, first.stderr);

  const failed = dispatch("后端开发-002", "--agent", "claude", "--model", "failed-model");
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /成员程序不可用。claude:启动失败/);
  assert.equal(panes().length, 2);

  const second = dispatch("后端开发-002", "--agent", "codex", "--codex-model", "alternate-model", "--thinking", "high");
  assert.equal(second.status, 0, second.stderr);
  assert.equal(panes().length, 3);
  assert.equal(new Set(panes().map((pane) => pane[1])).size, 1);
  assert.equal(tmux("list-windows", "-F", "#{window_id}").split("\n").length, 1);
  assert.equal(panes().find((pane) => pane[0] === lead)[5], "1");
  assert.match(readFileSync(board, "utf8"), /terminal-verified tmux claude chosen-model \S+ \S+ thinking=low/);
  assert.match(readFileSync(board, "utf8"), /terminal-verified tmux codex alternate-model \S+ \S+ thinking=high/);

  const busy = dispatch("后端开发-001", "--agent", "claude", "--model", "chosen-model");
  assert.equal(busy.status, 1);
  assert.match(busy.stderr, /没有已完成/);
  appendFileSync(board, "2026-01-01T00:00:00Z | done | F-001 | p6 | 后端开发 | 后端开发-001 | fixture\n");
  const otherAgent = dispatch("后端开发-001", "--agent", "codex", "--codex-model", "alternate-model");
  assert.equal(otherAgent.status, 1);
  assert.match(otherAgent.stderr, /该成员已绑定其他程序/);
  const otherLevel = dispatch("后端开发-001", "--agent", "claude", "--model", "chosen-model", "--thinking", "medium");
  assert.equal(otherLevel.status, 1);
  assert.match(otherLevel.stderr, /该成员的思考级别与本次派工不同/);
  const reuse = dispatch("后端开发-001", "--agent", "claude", "--model", "chosen-model", "--thinking", "low");
  assert.equal(reuse.status, 0, reuse.stderr);
  assert.equal(panes().length, 3);

  tmux("resize-window", "-t", lead, "-x", "90", "-y", "55");
  let layout;
  for (let attempt = 0; attempt < 25; attempt += 1) {
    layout = panes();
    if (layout.find((pane) => pane[0] === lead)[2] === "90") break;
    await delay(200);
  }
  const primary = layout.find((pane) => pane[0] === lead);
  assert.equal(primary[2], "90");
  assert.equal(primary[5], "1");
  assert.ok(layout.filter((pane) => pane[0] !== lead).every((pane) => Number(pane[4]) > Number(primary[4])));
  const received = readFileSync(join(root, ".fxcode", "received"), "utf8");
  assert.match(received, /argv claude --model chosen-model --effort low/);
  assert.match(received, /argv codex --model alternate-model -c model_reasoning_effort="high"/);
  assert.equal(received.match(/请读取并执行任务卡/g)?.length, 3);

  tmux("resize-window", "-t", lead, "-x", "60", "-y", "18");
  const queued = spawn(process.execPath, dispatchArgs("后端开发-003", "--agent", "claude", "--model", "chosen-model", "--wait"),
    { ...options, env, stdio: ["ignore", "ignore", "pipe"] });
  context.after(() => queued.kill());
  const exitStatus = new Promise((resolve, reject) => {
    queued.on("error", reject);
    queued.on("exit", resolve);
  });
  let queueMessage = "";
  for await (const chunk of queued.stderr) {
    queueMessage += chunk;
    if (queueMessage.includes("等待窗口空间")) {
      assert.equal(panes().length, 3);
      tmux("resize-window", "-t", lead, "-x", "160", "-y", "45");
      break;
    }
  }
  assert.match(queueMessage, /等待窗口空间/);
  assert.equal(await exitStatus, 0);
  assert.equal(panes().length, 4);
  assert.match(readFileSync(board, "utf8"), /后端开发-003.*terminal-verified/);

  // OpenCode's interactive interface takes no model or thinking flag.
  const opencodeLevel = dispatch("后端开发-004", "--agent", "opencode", "--thinking", "max");
  assert.equal(opencodeLevel.status, 1);
  assert.match(opencodeLevel.stderr, /OpenCode 的交互界面不接受命令行思考级别/);
  const opencodeModel = dispatch("后端开发-004", "--agent", "opencode", "--opencode-model", "opencode/model");
  assert.equal(opencodeModel.status, 1);
  assert.match(opencodeModel.stderr, /OpenCode 的交互界面不接受命令行模型参数/);
  assert.equal(panes().length, 4);

  const opencode = dispatch("后端开发-004", "--agent", "opencode");
  assert.equal(opencode.status, 0, opencode.stderr);
  assert.match(readFileSync(join(root, ".fxcode", "received"), "utf8"), /^argv opencode *$/m);
  assert.match(readFileSync(board, "utf8"), /terminal-verified tmux opencode 默认模型 \S+ \S+ thinking=默认/);
  assert.equal(panes().length, 5);

  const agyLevel = dispatch("后端开发-005", "--agent", "agy", "--model", "agy-chosen", "--thinking", "ultra");
  assert.equal(agyLevel.status, 1);
  assert.match(agyLevel.stderr, /agy 不支持思考级别 ultra。可选：low、medium、high、xhigh、max/);
  assert.equal(panes().length, 5);

  const agy = dispatch("后端开发-005", "--agent", "agy", "--agy-model", "agy-chosen", "--thinking", "xhigh");
  assert.equal(agy.status, 0, agy.stderr);
  assert.match(readFileSync(join(root, ".fxcode", "received"), "utf8"), /argv agy --model agy-chosen --effort xhigh/);
  assert.match(readFileSync(board, "utf8"), /terminal-verified tmux agy agy-chosen \S+ \S+ thinking=xhigh/);
  assert.equal(panes().length, 6);
});

test("rex 检测从 REX_BLOCK 反查 session；前置缺失时报错列明缺项与出路", (context) => {
  const root = mkdtempSync(join(tmpdir(), "team-rex-"));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, ".fxcode", "cards"), { recursive: true });
  writeFileSync(join(root, ".fxcode", "cards", "task.md"), "# Fixture");
  const bin = join(root, "bin");
  mkdirSync(bin);
  // 假 rex：只实现检测与派工需要的子命令，输出固定 JSON。
  writeFileSync(join(bin, "rex"), `#!/bin/sh
printf 'argv rex %s\\n' "$*" >> "\${REX_CALLS:-/dev/null}"
# 检测与派工调用都带 --autostart=false 前缀，跳过后再匹配子命令。
[ "$1" = "--autostart=false" ] && shift
case "$1 $2" in
  "block inspect")
    printf '{"session_id":"sess-1","block":{"window_id":"win-9"}}\\n' ;;
  "window inspect")
    printf '{"zoomed_block_id":null,"layers":[{"kind":"tiled","blocks":[],"layout":{"block_id":"\${REX_BLOCK}"}}]}' ;;
  "block call")
    printf '{"columns":160,"rows":45}\\n' ;;
  "split")
    printf '{"block_ids":["blk-new"]}\\n' ;;
  *)
    printf '{}' ;;
esac
`, { mode: 0o755 });
  const board = join(root, ".fxcode", "board.log");
  const card = ".fxcode/cards/task.md";
  const env = (extra = {}) => ({ ...process.env, REX_BIN: join(bin, "rex"),
    PATH: `${bin}:${process.env.PATH}`, ...extra });
  const run = (args, extra) => spawnSync(process.execPath,
    [script, ...args], { cwd: root, encoding: "utf8", timeout: 10000, env: env(extra) });

  // 前置缺失：无 REX_BLOCK 时报错列明缺项与出路，不手工搭窗。
  const noBlock = run(["detect"], { REX_BLOCK: "", REX_SESSION: "" });
  assert.equal(noBlock.status, 1);
  assert.match(noBlock.stderr, /REX_BLOCK（当前 shell 块不在 Rex 会话中）/);
  assert.match(noBlock.stderr, /出路二选一/);

  // REX_SESSION 缺失：从 REX_BLOCK 反查 session（block inspect 被调用）。
  const calls = join(root, ".fxcode", "rex-calls");
  const detect = run(["detect"], { REX_BLOCK: "blk-lead", REX_SESSION: "",
    REX_CALLS: calls });
  assert.equal(detect.status, 0, detect.stderr);
  assert.equal(detect.stdout.trim(), "rex");
  assert.match(readFileSync(calls, "utf8"), /argv rex --autostart=false block inspect blk-lead --json/);
});

test("board renders member dispatch status from board.log without a terminal", (context) => {
  const root = mkdtempSync(join(tmpdir(), "team-board-"));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, ".fxcode"));
  writeFileSync(join(root, ".fxcode", "board.log"), [
    "2026-01-01T00:00:00Z | channel | F-001 | rex | REX_SESSION 非空",
    "2026-01-01T00:00:01Z | dispatch | F-001 | p6 | 后端开发 | 后端开发-001 | task.md",
    "2026-01-01T00:00:02Z | done | F-001 | p6 | 后端开发 | 后端开发-001 | ok",
    "2026-01-01T00:00:03Z | dispatch | F-002 | p6 | 后端开发 | 后端开发-001 | task2.md",
    "2026-01-01T00:00:04Z | dispatch | F-002 | p6 | 端到端测试 | 端到端测试-001 | task3.md",
    "2026-01-01T00:00:05Z | blocked | F-002 | p6 | 端到端测试 | 端到端测试-001 | reason",
    "2026-01-01T00:00:06Z | done | F-002 | p6 | 后端开发 | 后端开发-002 | ok",
    "",
  ].join("\n"));
  const result = spawnSync(process.execPath, [script, "board"], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  // 同一成员取最新事件：后端开发-001 以 F-002 的派工为准，不是 F-001 的 done。
  assert.match(result.stdout, /\| 后端开发 \| 后端开发-001 \| F-002 \| p6 \| 已派工 \| 2026-01-01T00:00:03Z \|/);
  assert.match(result.stdout, /\| 端到端测试 \| 端到端测试-001 \| F-002 \| p6 \| 阻塞 \| 2026-01-01T00:00:05Z \|/);
  assert.match(result.stdout, /\| 后端开发 \| 后端开发-002 \| F-002 \| p6 \| 空闲 \| 2026-01-01T00:00:06Z \|/);
  // channel 不是派工状态，不出现在表中。
  assert.doesNotMatch(result.stdout, /channel/);

  const empty = mkdtempSync(join(tmpdir(), "team-board-missing-"));
  context.after(() => rmSync(empty, { recursive: true, force: true }));
  const missing = spawnSync(process.execPath, [script, "board"], { cwd: empty, encoding: "utf8" });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /缺少 \.fxcode\/board\.log/);
});
