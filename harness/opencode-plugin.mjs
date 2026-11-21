import { spawnSync } from "node:child_process";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const gate = fileURLToPath(new URL("./gate.mjs", import.meta.url));
const root = dirname(dirname(gate));
const edits = new Set(["write", "edit", "multiedit", "apply_patch"]);

function toolHook(event, tool, args, cwd = root) {
  if (!edits.has(tool)) return;
  const result = spawnSync("node", [gate, "hook", event, "--host", "opencode"], {
    cwd: root,
    input: JSON.stringify({ tool, cwd, args }),
    encoding: "utf8",
    timeout: 5_000,
    windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    if (event === "before") throw new Error("Ffxcode 无法执行文件校验。");
    console.warn("Ffxcode 未能检查工具执行结果。");
    return;
  }
  if (!result.stdout.trim()) return;
  const decision = JSON.parse(result.stdout);
  if (event === "before" && decision.deny === true) {
    throw new Error(decision.message || "Ffxcode 拒绝本次文件改动。");
  }
  if (event === "after" && decision.message) console.warn(decision.message);
}

// V1 uses server(). V2 reads id and setup() from the same plugin entry.
export default {
  id: "fxcode.project-hooks",
  async server({ directory } = {}) {
    return {
      "tool.execute.before": async (input, output) => toolHook("before", input.tool, output.args, directory),
      "tool.execute.after": async (input) => toolHook("after", input.tool, input.args, directory),
    };
  },
  async setup(context) {
    const directory = context.location?.directory ?? root;
    await context.tool.hook("execute.before", (event) => toolHook("before", event.tool, event.input, directory));
    await context.tool.hook("execute.after", (event) => {
      if (event.status === "completed") toolHook("after", event.tool, event.input, directory);
    });
  },
};
