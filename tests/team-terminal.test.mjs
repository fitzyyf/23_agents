import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../orchestrator/team-terminal.mjs", import.meta.url));
const hasTmux = spawnSync("tmux", ["-V"]).status === 0;

test("tmux dispatch verifies the window, applies the model and reflows on resize", { skip: !hasTmux, timeout: 20_000 }, async (context) => {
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
  writeFileSync(join(bin, "claude"),
    `#!/bin/sh
if [ "$2" = failed-model ]; then exit 1; fi
printf 'claude %s %s\\n' "$1" "$2" >> .fxcode/received
while IFS= read -r line; do printf '%s\\n' "$line" >> .fxcode/received; done
`, { mode: 0o755 });
  writeFileSync(join(bin, "codex"),
    `#!/bin/sh
printf 'codex %s %s\\n' "$1" "$2" >> .fxcode/received
while IFS= read -r line; do printf '%s\\n' "$line" >> .fxcode/received; done
`, { mode: 0o755 });

  const lead = tmux("new-session", "-d", "-x", "160", "-y", "45", "-P", "-F", "#{pane_id}", "sleep 60");
  const env = { ...process.env, TMUX: `${socket},0,0`, TMUX_PANE: lead,
    PATH: `${bin}${delimiter}${process.env.PATH}` };
  delete env.REX_BLOCK;
  const board = join(root, ".fxcode", "board.log");
  const card = ".fxcode/cards/task.md";
  const dispatchArgs = (member, ...args) => [script, "dispatch", "--feature", "F-001", "--stage", "p6",
    "--role", "backend-dev", "--member", member, "--card", card, ...args];
  const dispatch = (...args) => spawnSync(process.execPath, dispatchArgs(...args), { ...options, env });
  const panes = () => tmux("list-panes", "-t", lead,
    "-F", "#{pane_id} #{window_id} #{pane_width} #{pane_height} #{pane_top} #{pane_active}")
    .split("\n").map((row) => row.split(" "));

  const missing = dispatch("bd-001");
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /缺少模型名/);
  assert.equal(panes().length, 1);
  assert.equal(existsSync(board), false);

  const first = dispatch("bd-001", "--model", "chosen-model");
  assert.equal(first.status, 0, first.stderr);
  const fallback = dispatch("bd-002", "--model", "failed-model", "--codex-model", "alternate-model");
  assert.equal(fallback.status, 0, fallback.stderr);
  assert.equal(panes().length, 3);
  assert.equal(new Set(panes().map((pane) => pane[1])).size, 1);
  assert.equal(tmux("list-windows", "-F", "#{window_id}").split("\n").length, 1);
  assert.equal(panes().find((pane) => pane[0] === lead)[5], "1");
  assert.match(readFileSync(board, "utf8"), /terminal-verified tmux claude chosen-model/);
  assert.match(readFileSync(board, "utf8"), /terminal-verified tmux codex alternate-model.*claude:启动失败/);

  const busy = dispatch("bd-001", "--model", "chosen-model");
  assert.equal(busy.status, 1);
  assert.match(busy.stderr, /没有已完成/);
  appendFileSync(board, "2026-01-01T00:00:00Z | done | F-001 | p6 | backend-dev | bd-001 | fixture\n");
  const reuse = dispatch("bd-001", "--model", "chosen-model");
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
  assert.match(received, /claude --model chosen-model/);
  assert.match(received, /codex --model alternate-model/);
  assert.equal(received.match(/请读取并执行任务卡/g)?.length, 3);

  tmux("resize-window", "-t", lead, "-x", "60", "-y", "18");
  const queued = spawn(process.execPath, dispatchArgs("bd-003", "--model", "chosen-model", "--wait"),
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
  assert.match(readFileSync(board, "utf8"), /bd-003.*terminal-verified/);
});
