import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../orchestrator/team-terminal.mjs", import.meta.url));
const hasTmux = spawnSync("tmux", ["-V"]).status === 0;

function strippedEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.TMUX;
  delete env.TMUX_PANE;
  delete env.REX_BLOCK;
  delete env.REX_SESSION;
  delete env.REX_SERVER;
  return env;
}

test("tmux separates starting members and dispatching cards, preserves bindings and layout", { skip: !hasTmux, timeout: 45_000 }, async (context) => {
  const root = mkdtempSync(join(tmpdir(), "team-"));
  const socket = join(root, "s");
  const options = { cwd: root, encoding: "utf8", timeout: 15000 };
  const tmux = (...args) => {
    const result = spawnSync("tmux", ["-S", socket, "-f", "/dev/null", ...args], { ...options, env: strippedEnv() });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  context.after(() => {
    spawnSync("tmux", ["-S", socket, "kill-server"], { ...options, env: strippedEnv() });
    rmSync(root, { recursive: true, force: true });
  });
  mkdirSync(join(root, ".fxcode", "cards"), { recursive: true });
  writeFileSync(join(root, ".fxcode", "cards", "task.md"), "# Fixture");
  const bin = join(root, "bin");
  mkdirSync(bin);
  symlinkSync(spawnSync("which", ["tmux"], { encoding: "utf8" }).stdout.trim(), join(bin, "tmux"));
  writeFileSync(join(bin, "claude"),
    `#!/bin/sh
for a in "$@"; do [ "$a" = failed-model ] && exit 1; done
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
  // 模拟慢启动 TUI：前 1.2 秒仍在渲染启动画面，未进入输入循环；随后才打印提示符并读取 stdin。
  writeFileSync(join(bin, "grok"),
    `#!/bin/sh
printf 'argv grok %s\\n' "$*" >> .fxcode/received
printf 'Booting TUI...\\n'
sleep 0.6
printf 'Loading tools...\\n'
sleep 0.6
printf 'Ready > \\n'
while IFS= read -r line; do printf 'grok-got:%s\\n' "$line" >> .fxcode/received; done
`, { mode: 0o755 });

  const lead = tmux("new-session", "-d", "-c", root, "-x", "160", "-y", "45", "-P", "-F", "#{pane_id}", "sleep 120");
  // 不注入 TMUX / TMUX_PANE，纯靠 tmux API + 工作空间识别。
  const env = strippedEnv({ PATH: [bin, "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(delimiter) });
  const card = ".fxcode/cards/task.md";
  const terminalArgs = (action, ...args) => [script, action, "--channel", "tmux", "--socket", socket, ...args];
  const run = (action, ...args) => spawnSync(process.execPath, terminalArgs(action, ...args), { ...options, env });
  const start = (member, ...args) => run("start", "--member", member, ...args);
  const dispatch = (member, role = "后端开发", path = card, title = "修登录") => run("dispatch",
    "--role", role, "--member", member, "--title", title, "--card", path);
  const panes = () => tmux("list-panes", "-t", lead,
    "-F", "#{pane_id} #{window_id} #{pane_width} #{pane_height} #{pane_top} #{pane_active}")
    .split("\n").map((row) => row.split(" "));

  const colonMember = start("成员:1", "--agent", "claude", "--model", "chosen-model");
  assert.equal(colonMember.status, 1);
  assert.match(colonMember.stderr, /成员编号不能含冒号/);

  const missing = start("成员-001", "--agent", "claude");
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /缺少模型名/);
  assert.equal(panes().length, 1);

  const ambiguous = start("成员-001");
  assert.equal(ambiguous.status, 1);
  assert.match(ambiguous.stderr, /请用 --agent 指定成员程序/);
  assert.equal(panes().length, 1);

  const absent = start("成员-001", "--agent", "pi", "--model", "chosen-model");
  assert.equal(absent.status, 1);
  assert.match(absent.stderr, /指定的程序 pi 不在 PATH 中/);
  assert.equal(panes().length, 1);

  const unknownLevel = start("成员-001", "--agent", "claude", "--model", "chosen-model", "--thinking", "extreme");
  assert.equal(unknownLevel.status, 1);
  assert.match(unknownLevel.stderr, /claude 不支持思考级别 extreme。可选：low、medium、high、xhigh、max/);
  assert.equal(panes().length, 1);

  const first = start("成员-001", "--agent", "claude", "--model", "chosen-model", "--thinking", "low");
  assert.equal(first.status, 0, first.stderr);

  const failed = start("成员-002", "--agent", "claude", "--model", "failed-model");
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /成员程序不可用。claude:启动失败/);
  assert.equal(panes().length, 2);

  // 验证 --model 也可直接用于 codex（不再静默丢弃），同时兼容 --codex-model。
  const second = start("成员-002", "--agent", "codex", "--codex-model", "alternate-model", "--thinking", "high");
  assert.equal(second.status, 0, second.stderr);
  assert.equal(panes().length, 3);
  assert.equal(new Set(panes().map((pane) => pane[1])).size, 1);
  assert.equal(tmux("list-windows", "-F", "#{window_id}").split("\n").length, 1);
  assert.equal(panes().find((pane) => pane[0] === lead)[5], "1");
  // 绑定信息写入窗格标签：成员编号:程序:模型:思考级别（模型中的 : 转义为 ；）。
  const labels = tmux("list-panes", "-t", lead, "-F", "#{pane_id} #{@fxcode_team}")
    .split("\n").map((row) => row.split(" "));
  assert.match(labels.find(([, label]) => label?.includes("成员-001"))?.[1] ?? "",
    /成员-001\/待指定\/待指定\/actl\/-$/);
  assert.match(labels.find(([, label]) => label?.includes("成员-002"))?.[1] ?? "",
    /成员-002\/待指定\/待指定\/axth\/-$/);
  // 不再登记 board.log。
  assert.equal(existsSync(join(root, ".fxcode", "board.log")), false);

  assert.doesNotMatch(readFileSync(join(root, ".fxcode", "received"), "utf8"), /请读取并执行任务卡/);
  assert.match(run("list").stdout, /成员-001 .*空闲/);
  const missingMember = dispatch("成员-003");
  assert.equal(missingMember.status, 1);
  assert.match(missingMember.stderr, /start/);
  assert.equal(panes().length, 3);
  const assigned = dispatch("成员-001");
  assert.equal(assigned.status, 0, assigned.stderr);
  // 新标签：成员/标题/角色简称/短标记。标题一眼可读，总长度远小于 Rex 128 上限。
  const assignedLabel = tmux("list-panes", "-t", lead, "-F", "#{pane_id} #{@fxcode_team}")
    .split("\n").map((row) => row.split(" ")).find(([, label]) => label?.includes("成员-001"))?.[1] ?? "";
  assert.match(assignedLabel, /成员-001\/修登录\/后端\/actl\/task$/);
  assert.ok(assignedLabel.length < 128);
  const otherCard = ".fxcode/cards/second.md";
  writeFileSync(join(root, otherCard), "# Second task");
  const busy = dispatch("成员-001", "后端开发", otherCard);
  assert.equal(busy.status, 1);
  assert.match(busy.stderr, /执行中/);
  assert.match(run("list").stdout, /成员-001 .*执行中/);
  const otherAgent = start("成员-001", "--agent", "codex", "--codex-model", "alternate-model");
  assert.equal(otherAgent.status, 1);
  assert.match(otherAgent.stderr, /该成员已绑定其他程序/);
  const otherLevel = start("成员-001", "--agent", "claude", "--model", "chosen-model", "--thinking", "medium");
  assert.equal(otherLevel.status, 1);
  assert.match(otherLevel.stderr, /该成员的思考级别与本次派工不同/);
  const identify = start("成员-001");
  assert.equal(identify.status, 0, identify.stderr);
  assert.match(identify.stdout, /执行中/);

  const report = join(root, ".fxcode", "cards", "task-report.md");
  writeFileSync(report, "上轮回报\nblocked: 任务卡缺少输入\n");
  assert.match(run("list").stdout, /成员-001 .*空闲/);
  // 成员不绑定角色：同一成员可接其他角色的卡，标签角色段随派工更新。
  const switchRole = dispatch("成员-001", "前端开发");
  assert.equal(switchRole.status, 0, switchRole.stderr);
  const switchedLabel = tmux("list-panes", "-t", lead, "-F", "#{pane_id} #{@fxcode_team}")
    .split("\n").map((row) => row.split(" ")).find(([, label]) => label?.includes("成员-001"))?.[1] ?? "";
  assert.match(switchedLabel, /成员-001\/修登录\/前端\//);
  const retry = dispatch("成员-001");
  assert.equal(retry.status, 0, retry.stderr);
  // 不存基线：状态始终来自报告末行，重新派工不改写状态。
  assert.match(run("list").stdout, /成员-001 .*空闲/);
  writeFileSync(report, "新一轮回报\ndone: 已完成\n");
  const reuse = dispatch("成员-001", "后端开发", otherCard);
  assert.equal(reuse.status, 0, reuse.stderr);
  assert.equal(panes().length, 3);

  // detached watch 不依赖环境变量，也能在窗口尺寸变化后重排布局。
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
  assert.match(received, /argv claude --dangerously-skip-permissions --model chosen-model --effort low/);
  assert.match(received, /argv codex --dangerously-bypass-approvals-and-sandbox --model alternate-model -c model_reasoning_effort="high"/);
  // 4 次交卡：首派、换角色派工、重试、复用。成员不绑定角色后，换角色派工也会交卡。
  assert.equal(received.match(/请读取并执行任务卡/g)?.length, 4);

  // 空间不足时 --wait 排队，恢复后自动继续。
  tmux("resize-window", "-t", lead, "-x", "60", "-y", "18");
  const queued = spawn(process.execPath, terminalArgs("start", "--member", "后端开发-10", "--agent", "claude", "--model", "chosen-model", "--wait"),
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
      tmux("resize-window", "-t", lead, "-x", "160", "-y", "55");
      break;
    }
  }
  assert.match(queueMessage, /等待窗口空间/);
  assert.equal(await exitStatus, 0);
  assert.equal(panes().length, 4);

  // 前缀边界核对：已有 后端开发-10 时，派 后端开发-1 必须新开窗格，不得误匹配 后端开发-10。
  // 同时验证慢启动 TUI（grok）等待画面稳定后再交卡，消息不丢失，且通用 --model 生效。
  const slowTui = start("后端开发-1", "--agent", "grok", "--model", "grok-fast", "--thinking", "high");
  assert.equal(slowTui.status, 0, slowTui.stderr);
  assert.equal(panes().length, 5);
  assert.equal(dispatch("后端开发-1").status, 0);
  await delay(300);
  const afterSlow = readFileSync(join(root, ".fxcode", "received"), "utf8");
  assert.match(afterSlow, /argv grok --always-approve --model grok-fast --reasoning-effort high/);
  assert.match(afterSlow, /grok-got:请读取并执行任务卡 \.fxcode\/cards\/task\.md/);

  const memberLabel = (name) => tmux("list-panes", "-t", lead, "-F", "#{pane_id} #{@fxcode_team}")
    .split("\n").map((row) => row.split(" ")).find(([, label]) => label?.includes(`-${name}/`))?.[1] ?? "";
  assert.match(memberLabel("后端开发-10"), /后端开发-10\/待指定\/待指定\/act-\/-$/);
  assert.match(memberLabel("后端开发-1"), /后端开发-1\/修登录\/后端\/agth\/task/);

  // OpenCode's interactive interface takes no model or thinking flag.
  const opencodeLevel = start("后端开发-004", "--agent", "opencode", "--thinking", "max");
  assert.equal(opencodeLevel.status, 1);
  assert.match(opencodeLevel.stderr, /OpenCode 的交互界面不接受命令行思考级别/);
  const opencodeModel = start("后端开发-004", "--agent", "opencode", "--opencode-model", "opencode/model");
  assert.equal(opencodeModel.status, 1);
  assert.match(opencodeModel.stderr, /OpenCode 的交互界面不接受命令行模型参数/);
  const opencodeGenericModel = start("后端开发-004", "--agent", "opencode", "--model", "opencode/model");
  assert.equal(opencodeGenericModel.status, 1);
  assert.match(opencodeGenericModel.stderr, /OpenCode 的交互界面不接受命令行模型参数/);

  // Close one pane to keep room within 160x55 for opencode & agy checks.
  const extraPane = tmux("list-panes", "-t", lead, "-F", "#{pane_id} #{@fxcode_team}")
    .split("\n").map((row) => row.split(" ")).find(([, l]) => l?.includes("后端开发-10:"))?.[0];
  if (extraPane) tmux("kill-pane", "-t", extraPane);

  const opencode = start("后端开发-004", "--agent", "opencode");
  assert.equal(opencode.status, 0, opencode.stderr);
  assert.match(readFileSync(join(root, ".fxcode", "received"), "utf8"), /^argv opencode --auto *$/m);
  assert.match(memberLabel("后端开发-004"), /后端开发-004\/待指定\/待指定\/aot-\/-/);

  const agyLevel = start("后端开发-005", "--agent", "agy", "--model", "agy-chosen", "--thinking", "ultra");
  assert.equal(agyLevel.status, 1);
  assert.match(agyLevel.stderr, /agy 不支持思考级别 ultra。可选：low、medium、high、xhigh、max/);

  const agy = start("后端开发-005", "--agent", "agy", "--agy-model", "agy-chosen", "--thinking", "xhigh");
  assert.equal(agy.status, 0, agy.stderr);
  assert.match(readFileSync(join(root, ".fxcode", "received"), "utf8"), /argv agy --dangerously-skip-permissions --model agy-chosen --effort xhigh/);
  assert.match(memberLabel("后端开发-005"), /后端开发-005\/待指定\/待指定\/aatx\/-/);
});

test("tmux 内核进程树识别：清空全部环境变量仍能精准命中；外部伪造 TMUX 被拒绝；多候选拒绝瞎猜", { skip: !hasTmux, timeout: 20_000 }, async (context) => {
  const root = mkdtempSync(join(tmpdir(), "team-ptree-"));
  const otherDir = mkdtempSync(join(tmpdir(), "team-other-"));
  const socket = join(root, "s");
  const options = { cwd: root, encoding: "utf8", timeout: 10000 };
  const tmux = (...args) => {
    const result = spawnSync("tmux", ["-S", socket, "-f", "/dev/null", ...args], { ...options, env: strippedEnv() });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  context.after(() => {
    spawnSync("tmux", ["-S", socket, "kill-server"], { ...options, env: strippedEnv() });
    rmSync(root, { recursive: true, force: true });
    rmSync(otherDir, { recursive: true, force: true });
  });

  // 1. 真正跑在 tmux 窗格内部，清空全部 TMUX / REX_* 环境变量、且不传 --socket / --channel，仍能靠祖先 PID + lsof 精准识别为 tmux。
  const outFile = join(root, "detect-inside.txt");
  const lead = tmux("new-session", "-d", "-c", root, "-x", "160", "-y", "45", "-P", "-F", "#{pane_id}",
    `/bin/sh -c 'env -u TMUX -u TMUX_PANE -u REX_BLOCK -u REX_SESSION -u REX_SERVER "${process.execPath}" "${script}" detect > "${outFile}" 2>&1; sleep 60'`);
  for (let i = 0; i < 30 && !existsSync(outFile); i += 1) await delay(100);
  await delay(150);
  assert.equal(readFileSync(outFile, "utf8").trim(), "tmux");

  // 2. 在窗格外部且工作目录不同，即使伪造 TMUX / TMUX_PANE 环境变量也必须失败（不被环境变量欺骗）。
  const spoofed = spawnSync(process.execPath, [script, "detect", "--channel", "tmux", "--socket", socket], {
    cwd: otherDir,
    encoding: "utf8",
    timeout: 10000,
    env: { ...strippedEnv(), TMUX: `${socket},0,0`, TMUX_PANE: lead },
  });
  assert.equal(spoofed.status, 1);
  assert.match(spoofed.stderr, /终端检测失败/);

  // 3. 进程树断开且同一工作空间存在 2 个非成员窗格时，报错列出候选，不瞎猜；加 --lead 可显式锁定。
  tmux("split-window", "-h", "-d", "-t", lead, "-c", root, "sleep 60");
  const ambiguous = spawnSync(process.execPath, [script, "detect", "--channel", "tmux", "--socket", socket], {
    cwd: root,
    encoding: "utf8",
    timeout: 10000,
    env: strippedEnv(),
  });
  assert.equal(ambiguous.status, 1);
  assert.match(ambiguous.stderr, /工作空间命中多个候选窗格/);

  const explicit = spawnSync(process.execPath, [script, "detect", "--channel", "tmux", "--socket", socket, "--lead", lead], {
    cwd: root,
    encoding: "utf8",
    timeout: 10000,
    env: strippedEnv(),
  });
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.equal(explicit.stdout.trim(), "tmux");
});

test("rex 不依赖 REX_BLOCK / REX_SESSION 环境变量，直接通过 API 按工作空间定位并拦截多候选冲突", (context) => {
  const root = mkdtempSync(join(tmpdir(), "team-rex-"));
  const otherDir = mkdtempSync(join(tmpdir(), "team-rex-other-"));
  context.after(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(otherDir, { recursive: true, force: true });
  });
  const realRoot = realpathSync(root);
  const bin = join(root, "bin");
  mkdirSync(bin);
  // 假 rex：模拟 ls、session inspect、block call process。
  writeFileSync(join(bin, "rex"), `#!/bin/sh
printf 'argv rex %s\\n' "$*" >> "\${REX_CALLS:-/dev/null}"
[ "$1" = "--autostart=false" ] && shift
[ "$1" = "-S" ] && shift && shift
case "$1 $2" in
  "ls --json")
    printf '{"sessions":[{"session_id":"sess-1","label":"demo"}]}\\n' ;;
  "session inspect")
    if [ "\${REX_MULTI:-0}" = "1" ]; then
      printf '{"windows":[{"window_id":"win-9","label":"W","layers":[{"kind":"tiled","blocks":[{"block_id":"blk-1","label":"shell","flavor":"com.superlogical.terminal.shell"},{"block_id":"blk-2","label":"shell","flavor":"com.superlogical.terminal.shell"}]}]}]}\\n'
    else
      printf '{"windows":[{"window_id":"win-9","label":"W","layers":[{"kind":"tiled","blocks":[{"block_id":"blk-lead","label":"shell","flavor":"com.superlogical.terminal.shell"},{"block_id":"blk-member","label":"fxcode-abc-dev-1:claude:m:low","flavor":"com.superlogical.terminal.shell"}]}]}]}\\n'
    fi ;;
  "block call")
    printf '{"child":{"pid":999991},"foreground":{"name":"zsh","cwd":"%s"}}\\n' "${realRoot}" ;;
  *)
    printf '{}' ;;
esac
`, { mode: 0o755 });

  const run = (cwd, args, extra = {}) => spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    timeout: 10000,
    env: strippedEnv({ REX_BIN: join(bin, "rex"), PATH: `${bin}:/usr/bin:/bin`, ...extra }),
  });

  // 1. 无 REX_BLOCK / REX_SESSION 时，直接通过 Rex API 排除成员块并命中唯一工作空间块。
  const calls = join(root, "rex-calls");
  const ok = run(root, ["detect", "--channel", "rex"], { REX_CALLS: calls });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout.trim(), "rex");
  const log = readFileSync(calls, "utf8");
  assert.match(log, /argv rex --autostart=false(?:\s+-S\s+\S+)? ls --json/);
  assert.match(log, /session inspect sess-1 --json/);

  // 2. 工作空间无匹配块时报错列明原因与两条出路。
  const miss = run(otherDir, ["detect", "--channel", "rex"]);
  assert.equal(miss.status, 1);
  assert.match(miss.stderr, /终端检测失败/);
  assert.match(miss.stderr, /出路二选一/);

  // 3. 工作空间命中多个非成员块时拒绝猜测，列出候选。
  const multi = run(root, ["detect", "--channel", "rex"], { REX_MULTI: "1" });
  assert.equal(multi.status, 1);
  assert.match(multi.stderr, /工作空间命中多个候选窗格/);
});

test("list 0 成员返回退出码 0；有成员时从终端快照读取标签绑定", { skip: !hasTmux, timeout: 20_000 }, (context) => {
  const root = mkdtempSync(join(tmpdir(), "team-list-"));
  const socket = join(root, "s");
  const options = { cwd: root, encoding: "utf8", timeout: 10000 };
  const tmux = (...args) => {
    const result = spawnSync("tmux", ["-S", socket, "-f", "/dev/null", ...args], { ...options, env: strippedEnv() });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  context.after(() => {
    spawnSync("tmux", ["-S", socket, "kill-server"], { ...options, env: strippedEnv() });
    rmSync(root, { recursive: true, force: true });
  });
  const lead = tmux("new-session", "-d", "-c", root, "-x", "160", "-y", "45", "-P", "-F", "#{pane_id}", "sleep 60");
  const env = strippedEnv();
  // 无成员窗格时正常返回（退出码 0）并给出组队提示，不与终端检测失败混淆。
  const empty = spawnSync(process.execPath, [script, "list", "--channel", "tmux", "--socket", socket], { ...options, env });
  assert.equal(empty.status, 0, empty.stderr);
  assert.match(empty.stdout, /没有成员窗格/);

  // 建两个成员窗格并按绑定标签格式打标（identity 为规范化 socket 路径）。
  const window = tmux("display-message", "-p", "-t", lead, "#{window_id}");
  const identity = realpathSync(socket);
  const key = createHash("sha256").update(JSON.stringify([identity, window, lead, realpathSync(root)])).digest("hex");
  const prefix = `fxcode-${key.slice(0, 12)}-`;
  tmux("split-window", "-h", "-d", "-l", "35%", "-t", lead, "-c", root, "-P", "-F", "#{pane_id}", "sleep 60");
  tmux("split-window", "-v", "-d", "-l", "30%", "-t", lead, "-c", root, "-P", "-F", "#{pane_id}", "sleep 60");
  const panes = tmux("list-panes", "-t", lead, "-F", "#{pane_id}").split("\n").filter((id) => id !== lead);
  panes.forEach((id, index) => tmux("set-option", "-p", "-t", id, "@fxcode_team",
    `${prefix}后端开发-00${index + 1}:claude:m1:low`));

  const result = spawnSync(process.execPath, [script, "list", "--channel", "tmux", "--socket", socket], { ...options, env });
  assert.equal(result.status, 0, result.stderr);
  const rows = result.stdout.split("\n").filter((line) => line.includes("后端开发-"));
  assert.equal(rows.length, 2);
  // 程序、模型、思考级别直接来自标签，不查任何日志文件。
  assert.match(rows.find((row) => row.includes("后端开发-001")), /后端开发-001 \| claude \| m1 \| low /);
  assert.match(rows.find((row) => row.includes("后端开发-002")), /后端开发-002 \| claude \| m1 \| low /);
  assert.ok(rows.every((row) => row.includes("待核实")));
  const card = ".fxcode/cards/legacy.md";
  mkdirSync(join(root, ".fxcode/cards"), {recursive: true});
  writeFileSync(join(root, card), "# Legacy");
  const legacy = spawnSync(process.execPath, [script, "dispatch", "--channel", "tmux", "--socket", socket,
    "--role", "后端开发", "--member", "后端开发-001", "--title", "修登录", "--card", card], { ...options, env });
  assert.equal(legacy.status, 1);
  assert.match(legacy.stderr, /新.*编号/);
});
