import { spawnSync } from "node:child_process";
import { accessSync, constants, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmdirSync, unlinkSync, writeFileSync, } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { codingAgents, inspectProject } from "./detect.mjs";
import { hostFiles } from "./host-config.mjs";
const distribution = dirname(fileURLToPath(import.meta.url));
const source = dirname(distribution);
const packageRoot = dirname(source);
const projectFolder = ".fxcode";
function projectDoc(name) {
    const document = readFileSync(join(packageRoot, name), "utf8")
        .replaceAll("SPEC-STANDARD.md", "CONTRACT.md")
        .replaceAll("templates/issue.md", "issue.md");
    return Buffer.from(document);
}
function fileInfo(path) {
    try {
        return lstatSync(path);
    }
    catch (error) {
        const code = error.code;
        if (code === "ENOENT" || code === "ENOTDIR")
            return undefined;
        throw error;
    }
}
function cliOutput(command, args, cwd) {
    const result = spawnSync(command, args, { cwd, encoding: "utf8", timeout: 5_000, windowsHide: true });
    return result.status === 0 ? result.stdout.trim() : undefined;
}
function inside(root, path) {
    const name = relative(root, path);
    return name !== "" && !isAbsolute(name) && name !== ".." && !name.startsWith(`..${sep}`);
}
function projectGit(root) {
    const version = cliOutput("git", ["--version"], root);
    if (!version)
        return { available: false, projectRoot: false };
    const top = cliOutput("git", ["rev-parse", "--show-toplevel"], root);
    return { available: true, projectRoot: top !== undefined && realpathSync(top) === root };
}
function template(name, data) {
    return { name, content: Buffer.from(JSON.stringify(data, null, 2) + "\n") };
}
function projectFiles(project, version) {
    const docs = {
        "CONTRACT.md": "spec/SPEC-STANDARD.md",
        "START.md": "templates/kickoff.md",
        "issue.md": "templates/issue.md",
        "SPEC-protocol.md": "spec/SPEC-protocol.md",
        "gherkin.md": "spec/gherkin.md",
        "db-design.md": "spec/db-design.md",
        "dev-team.md": "spec/dev-team.md",
        "intake.md": "spec/intake.md",
        "rules.md": "spec/behavior-rules.md",
    };
    return [
        ...Object.entries(docs).map(([name, path]) => ({ name: `${projectFolder}/${name}`, content: projectDoc(path) })),
        template(`${projectFolder}/install.json`, { version }),
        { name: `${projectFolder}/team-terminal.mjs`, content: readFileSync(join(packageRoot, "orchestrator/team-terminal.mjs")) },
        ...["gate.mjs", "hook-protocol.mjs", "test-reporter.mjs", "center.mjs"].map((name) => ({
            name: `${projectFolder}/${name}`, content: readFileSync(join(distribution, name)),
        })),
        ...["task.example.json", "pre-commit"].map((name) => ({
            name: `${projectFolder}/${name}`, content: readFileSync(join(source, name)), executable: name === "pre-commit",
        })),
        { name: "docs/README.md", content: projectDoc("templates/docs-readme.md") },
        ...["bidding", "proposal", "solution", "design", "module-spec", "communication", "research"].map((folder) => ({
            name: `docs/${folder}/.gitkeep`, content: Buffer.alloc(0),
        })),
        ...readdirSync(join(packageRoot, "templates/intake"), { withFileTypes: true })
            .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
            .map(({ name }) => ({
            name: `${projectFolder}/templates/intake/${name}`, content: projectDoc(`templates/intake/${name}`),
        })),
        ...["SKILL.md", "examples.md"].map((name) => ({
            name: `${projectFolder}/skills/doc-style/${name}`,
            content: readFileSync(join(packageRoot, "skills/doc-style", name)),
        })),
        ...testProfiles(project),
    ];
}
function testProfiles(project) {
    const languages = new Set(project.languages.map(({ name }) => name));
    const profiles = [];
    if (languages.has("TypeScript") || languages.has("JavaScript")) {
        profiles.push("node");
    }
    if (languages.has("Java"))
        profiles.push("java");
    if (languages.has("Python"))
        profiles.push("python");
    return profiles.map((profile) => {
        const path = `templates/test-config/${profile}.md`;
        return { name: `${projectFolder}/${path}`, content: projectDoc(path) };
    });
}
function hookFiles(root, choice, wantGit, project, git, hints) {
    const selected = choice === "none" ? undefined : choice ??
        (project.agents.length === 1 ? project.agents[0].name : undefined);
    const agent = {
        name: selected ?? null, state: choice === "none" ? "not-requested" : "unidentified",
        authorization: "not-applicable", triggerVerified: false,
    };
    const gitHook = { name: "pre-commit", state: "not-requested", authorization: "not-applicable", triggerVerified: false };
    const files = [];
    const registrations = selected ? hostFiles(selected, source) : [];
    if (registrations.length) {
        files.push(...registrations.map((file) => (file.entry ? file : { ...file, hook: "agent" })));
        agent.state = "planned";
        agent.authorization = "unverified";
        hints.push("按 Agent 提示核对项目 Hook 权限。运行 node .fxcode/gate.mjs hooks 查看已收到的事件。");
    }
    else if (selected) {
        agent.state = "unsupported";
        hints.push("该 Agent 暂无项目 Hook 适配。由 Agent 直接运行 .fxcode/gate.mjs。");
    }
    else if (choice !== "none") {
        hints.push(`未能确定唯一的 Coding Agent。可用 --agent 指定：${codingAgents.join("、")}、none。`);
    }
    if (wantGit) {
        const path = git.projectRoot
            ? cliOutput("git", ["rev-parse", "--path-format=absolute", "--git-path", "hooks/pre-commit"], root)
            : undefined;
        if (path && inside(root, path)) {
            files.push({ name: relative(root, path), content: readFileSync(join(source, "pre-commit")), executable: true, hook: "git" });
            gitHook.state = "planned";
        }
        else {
            gitHook.state = "unavailable";
            hints.push("目标目录没有可安全接入的 Git Hook。基础安装可继续。");
        }
    }
    return { files, hooks: { agent, git: gitHook } };
}
function inspectFile(root, file) {
    const path = join(root, file.name);
    let parent = dirname(path);
    let existingParent;
    while (parent !== root) {
        const current = fileInfo(parent);
        if (current && !current.isDirectory()) {
            return { state: "conflict", conflict: relative(root, parent).split(sep).join("/") };
        }
        if (current)
            existingParent ??= parent;
        parent = dirname(parent);
    }
    const existing = fileInfo(path);
    if (!existing) {
        accessSync(existingParent ?? root, constants.W_OK);
        return { state: "planned" };
    }
    // A project's own entry file stays as it is. The report tells the maintainer what to add.
    if (file.entry && !(existing.isFile() && readFileSync(path).equals(file.content)))
        return { state: "skipped" };
    const executable = !file.executable || process.platform === "win32" || (existing.mode & 0o100);
    if (!existing.isFile() || !executable || !readFileSync(path).equals(file.content)) {
        return { state: "conflict", conflict: file.name };
    }
    return { state: "reused" };
}
function makeDirectory(path, created) {
    if (fileInfo(path)?.isDirectory())
        return;
    makeDirectory(dirname(path), created);
    mkdirSync(path);
    created.push(path);
}
function installFiles(root, files) {
    const created = [];
    const directories = [];
    try {
        for (const file of files) {
            const path = join(root, file.name);
            makeDirectory(dirname(path), directories);
            writeFileSync(path, file.content, { flag: "wx", mode: file.executable ? 0o755 : 0o644 });
            created.push(file);
        }
        const selfCheck = spawnSync(process.execPath, [join(root, projectFolder, "gate.mjs"), "selfcheck"], {
            cwd: root, stdio: "ignore", timeout: 10_000, windowsHide: true,
        });
        if (selfCheck.status !== 0)
            throw new Error("校验工具自检未通过。");
    }
    catch (error) {
        let cleanupError = false;
        for (const file of created.reverse()) {
            const path = join(root, file.name);
            try {
                if (fileInfo(path)?.isFile() && readFileSync(path).equals(file.content))
                    unlinkSync(path);
            }
            catch {
                cleanupError = true;
            }
        }
        for (const path of directories.reverse()) {
            try {
                if (fileInfo(path)?.isDirectory())
                    rmdirSync(path);
            }
            catch {
                cleanupError = true;
            }
        }
        if (cleanupError) {
            throw new Error("安装未完成，部分新建路径未能自动清理。请重新预检。", { cause: error });
        }
        throw error;
    }
}
// Installer-owned files: everything this package may write except entry files and host hooks.
// Upgrade overwrites these in place when their content differs from the package.
function installerOwnedFiles(root, version) {
    const project = inspectProject(root);
    const files = [...projectFiles(project, version)];
    for (const profile of ["node", "java", "python"]) {
        const path = `templates/test-config/${profile}.md`;
        files.push({ name: `${projectFolder}/${path}`, content: projectDoc(path) });
    }
    return [...new Map(files.map((file) => {
            const name = file.name.split(sep).join("/");
            return [name, { ...file, name, entry: undefined }];
        })).values()];
}
// Uninstall keeps everything except files whose bytes still equal what this package writes.
function uninstallCandidates(root, version) {
    const project = inspectProject(root);
    const files = [...projectFiles(project, version)];
    for (const agent of codingAgents)
        files.push(...hostFiles(agent, source));
    const git = projectGit(root);
    const hookPath = git.projectRoot
        ? cliOutput("git", ["rev-parse", "--path-format=absolute", "--git-path", "hooks/pre-commit"], root)
        : undefined;
    if (hookPath && inside(root, hookPath)) {
        files.push({ name: relative(root, hookPath), content: readFileSync(join(source, "pre-commit")), executable: true, hook: "git" });
    }
    return [...new Map(files.map((file) => {
            const name = file.name.split(sep).join("/");
            return [name, { ...file, name }];
        })).values()];
}
function uninstallProject(root, check) {
    const version = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")).version;
    const deleted = [];
    const skipped = [];
    const directories = [];
    const protectedPaths = [`${projectFolder}/task.json`, `${projectFolder}/center.json`, `${projectFolder}/evidence/`];
    for (const file of uninstallCandidates(root, version)) {
        const path = join(root, file.name);
        const info = fileInfo(path);
        if (!info?.isFile())
            continue;
        if (readFileSync(path).equals(file.content)) {
            if (!check)
                unlinkSync(path);
            deleted.push(file.name);
            for (let parent = dirname(path); parent !== root; parent = dirname(parent))
                directories.push(parent);
        }
        else if (file.name.startsWith(`${projectFolder}/`) || file.name.startsWith("docs/")) {
            skipped.push({ name: file.name, reason: "changed" });
        }
        else {
            skipped.push({ name: file.name, reason: "project-original" });
        }
    }
    for (const name of protectedPaths) {
        if (fileInfo(join(root, name)))
            skipped.push({ name, reason: "user-data" });
    }
    for (const dir of [...new Set(directories)].sort((a, b) => b.length - a.length)) {
        try {
            rmdirSync(dir);
        }
        catch {
            // 非空目录保留：rmdir 只移除空目录
        }
    }
    const kept = new Set([...deleted, ...skipped.map(({ name }) => name)]);
    const retained = [];
    const evidenceDir = join(root, projectFolder, "evidence");
    const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const path = join(dir, entry.name);
            if (entry.isDirectory()) {
                if (path === evidenceDir)
                    continue;
                walk(path);
            }
            else {
                const name = relative(root, path).split(sep).join("/");
                if (!kept.has(name))
                    retained.push(name);
            }
        }
    };
    const hints = [];
    if (!fileInfo(join(root, projectFolder))) {
        hints.push("未检测到 .fxcode 安装目录。没有可卸载的文件。");
    }
    else {
        walk(join(root, projectFolder));
        if (!deleted.length)
            hints.push("没有与本安装包内容一致的文件。未删除任何文件。");
    }
    if (check)
        hints.push("预览模式，未删除文件。");
    console.log(JSON.stringify({
        mode: check ? "uninstall-check" : "uninstall",
        version,
        files: { deleted, skipped, retained },
        hints,
    }, null, 2));
}
// Installer-owned files that earlier versions wrote and this package no longer ships.
// Upgrade overwrites installer-owned files regardless of local edits, so it removes these the same way.
const retiredFiles = [
    ...["backend-dev", "domain-expert", "e2e-dev", "frontend-dev", "knowledge-manager", "system-architect", "team-lead"]
        .map((name) => `${projectFolder}/roles/${name}.md`),
    `${projectFolder}/agent-template.md`,
    `${projectFolder}/roles/code-reviewer.md`,
    `${projectFolder}/roles/design-reviewer.md`,
    `${projectFolder}/roles/unit-tester.md`,
    `${projectFolder}/roles/e2e-tester.md`,
    `${projectFolder}/roles/acceptance-tester.md`,
    `${projectFolder}/roles/spec-owner.md`,
    `${projectFolder}/templates/intake/card-intake-de.md`,
    `${projectFolder}/templates/intake/card-intake-so.md`,
    `${projectFolder}/team.md`,
];
// Upgrade aligns installer-owned spec and tool files to the package. Entry files and
// project data (task.json, center.json, evidence/, cards/, product/, features/) stay.
function upgradeProject(root, check) {
    const version = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")).version;
    const updated = [];
    const reused = [];
    const missing = [];
    const hints = [];
    for (const file of installerOwnedFiles(root, version)) {
        const path = join(root, file.name);
        const info = fileInfo(path);
        if (!info?.isFile()) {
            // 新版本新增的规范文件直接补齐。旧版本安装后新文件不存在属预期。
            if (!check) {
                makeDirectory(dirname(path), []);
                writeFileSync(path, file.content, { flag: "wx", mode: file.executable ? 0o755 : 0o644 });
            }
            missing.push(file.name);
            continue;
        }
        if (readFileSync(path).equals(file.content)) {
            reused.push(file.name);
            continue;
        }
        if (!check) {
            makeDirectory(dirname(path), []);
            writeFileSync(path, file.content, { mode: info.mode });
        }
        updated.push(file.name);
    }
    const retired = [];
    for (const name of retiredFiles) {
        const path = join(root, name);
        if (!fileInfo(path)?.isFile())
            continue;
        if (!check)
            unlinkSync(path);
        retired.push(name);
    }
    // 升级不覆盖入口文件。与当前模板不一致的入口文件点名报告，提示维护者手工合并新规则。
    // 多个宿主共用同一入口文件名（如 AGENTS.md），按名字去重。
    const entryStale = [];
    const seenEntries = new Set();
    for (const agent of codingAgents) {
        for (const file of hostFiles(agent, source)) {
            if (!file.entry || seenEntries.has(file.name))
                continue;
            seenEntries.add(file.name);
            const path = join(root, file.name);
            if (!fileInfo(path)?.isFile())
                continue;
            if (!readFileSync(path).equals(file.content))
                entryStale.push(file.name);
        }
    }
    if (entryStale.length) {
        hints.push(`入口文件与当前模板不一致（未覆盖，内容保留）：${entryStale.join("、")}。请处理：` +
            `① 用安装包 harness/entry.md 的内容替换这些入口文件（只把 team-lead 换成你项目的角色称谓）；` +
            `② 行为规则（定案、图示、汇报、文档语言）已自动写入 .fxcode/rules.md，入口文件不再整段书写规则，` +
            `此前手工加进入口的规则段删除即可，不会丢失。`);
    }
    if (!fileInfo(join(root, projectFolder))) {
        hints.push("未检测到 .fxcode 安装目录。请先安装再升级。");
        process.exitCode = 1;
    }
    if (check && (updated.length || retired.length))
        hints.push("预览模式，未写入文件。重新运行去掉 --check 执行升级。");
    if (!check && updated.length)
        hints.push("重开会话使更新后的 Hook 生效。");
    if (retired.length)
        hints.push(`${check ? "将删除" : "已删除"} ${retired.length} 个新版本不再提供的安装器文件。`);
    if (missing.length)
        hints.push(`补齐 ${missing.length} 个本地缺少的安装器文件（如新版本新增的规范文件）。`);
    if (!check) {
        const selfCheck = spawnSync(process.execPath, [join(root, projectFolder, "gate.mjs"), "selfcheck"], {
            cwd: root, stdio: "ignore", timeout: 10_000, windowsHide: true,
        });
        if (selfCheck.status !== 0) {
            throw new Error("升级后自检未通过。请核对报告中的 updated 清单。");
        }
    }
    console.log(JSON.stringify({
        mode: check ? "upgrade-check" : "upgrade",
        version,
        files: { updated: check ? [] : updated, reused, missing, planned: check ? updated : [], retired, entryStale },
        selfcheck: !check ? "passed" : "not-run",
        hints,
    }, null, 2));
}
function main() {
    if (Number(process.versions.node.split(".")[0]) < 22) {
        throw new Error("需要 Node.js 22 或更新版本。请切换版本后重新运行。");
    }
    const parsed = parseArgs({
        options: {
            agent: { type: "string" }, "git-hook": { type: "boolean" }, check: { type: "boolean" }, help: { type: "boolean" },
            center: { type: "string" }, "center-project": { type: "string" }, uninstall: { type: "boolean" }, upgrade: { type: "boolean" },
        },
        allowPositionals: true,
    });
    const choice = parsed.values.agent;
    if (parsed.values.help) {
        console.log(`用法：install.sh [项目目录] [--agent <${codingAgents.join("|")}|none>] [--git-hook] [--uninstall] [--upgrade] [--check] [--center <url> [--center-project <id>]]`);
        return;
    }
    const center = parsed.values.center;
    const centerProject = parsed.values["center-project"];
    if (centerProject && !center)
        throw new Error("--center-project 必须与 --center 一起使用。");
    if (center) {
        let valid = false;
        try {
            const url = new URL(center);
            valid = url.protocol === "http:" || url.protocol === "https:";
        }
        catch {
            valid = false;
        }
        if (!valid)
            throw new Error("--center 必须是 http 或 https 地址。");
    }
    if (parsed.positionals.length > 1)
        throw new Error("请提供一个项目目录。");
    if (choice && choice !== "none" && !codingAgents.includes(choice)) {
        throw new Error(`无法识别指定的 Coding Agent。可选：${codingAgents.join("、")}、none。`);
    }
    const root = realpathSync(parsed.positionals[0] ?? ".");
    if (!fileInfo(root)?.isDirectory())
        throw new Error("目标路径必须是已有目录。");
    accessSync(root, constants.R_OK | constants.W_OK);
    if (parsed.values.uninstall) {
        if (center || centerProject)
            throw new Error("--uninstall 不接受 --center 或 --center-project。");
        uninstallProject(root, parsed.values.check === true);
        return;
    }
    if (parsed.values.upgrade) {
        if (center || centerProject)
            throw new Error("--upgrade 不接受 --center 或 --center-project。需要改上报配置时重新安装。");
        if (parsed.values["git-hook"])
            throw new Error("--upgrade 不接受 --git-hook。需要改 Hook 时重新安装。");
        upgradeProject(root, parsed.values.check === true);
        return;
    }
    const hints = [];
    const project = inspectProject(root);
    const git = projectGit(root);
    if (!project.languages.length)
        hints.push("未识别项目语言。可继续使用基础规范。");
    if (!project.frameworks.length)
        hints.push("未识别项目框架。");
    if (!project.databases.length)
        hints.push("未识别数据库。");
    if (fileInfo(join(root, ".harness")))
        hints.push("检测到旧版 .harness。安装保留原目录。请根据项目需要手工合并 Hook。");
    const selection = hookFiles(root, choice, parsed.values["git-hook"] === true, project, git, hints);
    const version = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")).version;
    const centerFile = center ? [{
            name: `${projectFolder}/center.json`,
            content: Buffer.from(JSON.stringify({
                endpoint: center,
                project: centerProject ?? basename(root),
            }, null, 2) + "\n"),
        }] : [];
    const candidates = [...projectFiles(project, version), ...selection.files, ...centerFile]
        .map((file) => ({ ...file, name: file.name.split(sep).join("/") }));
    const files = [...new Map(candidates.map((file) => [file.name, file])).values()];
    const results = new Map(files.map((file) => [file.name, inspectFile(root, file)]));
    const conflicts = [...new Set([...results.values()].flatMap(({ conflict }) => conflict ? [conflict] : []))];
    const planned = files.filter((file) => results.get(file.name)?.state === "planned");
    const reused = files.filter((file) => results.get(file.name)?.state === "reused");
    for (const file of files) {
        if (results.get(file.name)?.state === "skipped") {
            hints.push(`已有 ${file.name}，安装器未修改。请在其中加入一行：开工前读 .fxcode/START.md 和 .fxcode/CONTRACT.md。`);
        }
    }
    const check = parsed.values.check === true;
    if (conflicts.length) {
        process.exitCode = 1;
        hints.push("已有内容冲突。请核对报告中的路径和现有配置。安装器未写入文件。");
        for (const target of selection.files) {
            if (results.get(target.name.split(sep).join("/"))?.state !== "conflict")
                continue;
            if (target.hook)
                selection.hooks[target.hook].state = "conflict";
        }
    }
    else if (!check) {
        installFiles(root, planned);
        for (const hook of Object.values(selection.hooks)) {
            if (hook.state === "planned")
                hook.state = "configured";
        }
    }
    console.log(JSON.stringify({
        mode: check ? "check" : "install",
        version,
        environment: { node: process.versions.node, git },
        project,
        hooks: selection.hooks,
        selfcheck: !check && !conflicts.length ? "passed" : "not-run",
        files: {
            created: !check && !conflicts.length ? planned.map(({ name }) => name) : [],
            planned: check || conflicts.length ? planned.map(({ name }) => name) : [],
            reused: reused.map(({ name }) => name),
        },
        center: { state: center ? "configured" : "not-requested" },
        conflicts,
        hints,
    }, null, 2));
}
try {
    main();
}
catch (error) {
    const code = error.code;
    const message = code?.startsWith("ERR_PARSE_ARGS_") ? "安装参数无效。用 --help 查看用法。" :
        error instanceof Error && code === undefined ? error.message : "无法访问目标目录或读写安装包文件。";
    console.error(`安装失败：${message}`);
    process.exitCode = 1;
}
