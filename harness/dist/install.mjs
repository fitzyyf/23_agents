import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { accessSync, constants, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, symlinkSync, rmdirSync, unlinkSync, writeFileSync, } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { codingAgents, inspectProject } from "./detect.mjs";
import { hasSharedSkill, runSharedSkills } from "./shared-skills.mjs";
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
// Windows 的 junction 会把相对目标规范化为绝对路径，readlinkSync 与期望字符串不相等。
// 比较时统一解析为绝对路径；目标不存在时也能用 path.resolve 得到稳定结果。
function linkMatches(path, expected) {
    const actual = readlinkSync(path);
    return resolve(dirname(path), actual) === resolve(dirname(path), expected);
}
// 旧版组队与派工技能装在全局目录。新版已项目级安装，提示用户删除旧副本。
function staleGlobalHint(hints) {
    const stale = ["fxcode-team", "fxcode-dispatch", "fx-team", "fx-dispatch"].filter((name) => [".claude", ".codex", ".agents", ".pi", ".opencode", ".cursor", ".gemini", ".grok"]
        .some((host) => fileInfo(join(homedir(), host, "skills", name, "SKILL.md"))?.isFile()));
    if (stale.length) {
        hints.push(`全局技能目录仍有旧版 ${stale.join("、")}。新版已装进项目并随升级覆盖。请删除全局副本，避免同名技能并存。`);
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
        "templates/scenario-report.html": "templates/scenario-report.html",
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
            name: `${projectFolder}/skills/fx-write-style/${name}`,
            content: readFileSync(join(packageRoot, "skills/fx-write-style", name)),
        })),
        ...["fx-team", "fx-dispatch"].flatMap((name) => linkSkill(name)),
        ...testProfiles(project),
    ];
}
// 正文放宿主无关的 .fxcode/skills/，一组固定工具目录用软连接指向它。
// 安装时不检测当前宿主：所有工具目录一次装齐，切换工具不需要重新安装。
// Windows 无软连接权限时退化为实体副本，规则仍可读。
const skillHostDirs = [
    // Claude Code 官方项目技能目录。
    ".claude/skills",
    // Codex、Antigravity 官方工作区技能目录；OpenCode 也兼容。
    ".agents/skills",
    // OpenCode 官方项目技能目录。
    ".opencode/skills",
    // Pi 项目技能目录（社区资料，官方核心页未给出路径）。
    ".pi/skills",
    // 其余工具目录按同一份正文装齐；软连接读取行为未经官方文档确认。
    ".codex/skills", ".cursor/skills", ".gemini/skills", ".grok/skills", ".github/skills",
];
function linkSkill(name) {
    const sourceDir = join(packageRoot, "skills", name);
    const bodyDir = `${projectFolder}/skills/${name}`;
    // 正文按目录整体发货：多文件技能（references/、LICENSE）与单文件技能走同一条路径。
    const bodies = readdirSync(sourceDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => {
        const path = relative(sourceDir, join(entry.parentPath, entry.name));
        return { name: `${bodyDir}/${path}`, content: readFileSync(join(sourceDir, path)) };
    });
    const content = readFileSync(join(sourceDir, "SKILL.md"));
    return [
        ...bodies,
        ...skillHostDirs.map((hostDir) => {
            const item = `${hostDir}/${name}`;
            const fromDepth = item.split("/").length - 1;
            const up = Array.from({ length: fromDepth }, () => "..").join("/");
            return { name: item, link: `${up}/${bodyDir}`, content };
        }),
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
    if (file.link) {
        // 只认指向正确目标的软连接；Windows 退化副本按内容识别。其余实体文件视为冲突，不覆盖。
        if (existing.isSymbolicLink() && linkMatches(path, file.link))
            return { state: "reused" };
        if (process.platform === "win32" && existing.isFile() && readFileSync(path).equals(file.content)) {
            return { state: "reused" };
        }
        return { state: "conflict", conflict: file.name };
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
            // Windows 无软连接权限时退化成实体副本，规则仍可读；升级按文件覆盖处理。
            if (file.link) {
                try {
                    symlinkSync(file.link, path, "junction");
                    created.push(file);
                    continue;
                }
                catch {
                    writeFileSync(path, file.content, { flag: "wx", mode: 0o644 });
                    created.push({ ...file, link: undefined });
                    continue;
                }
            }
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
                const info = fileInfo(path);
                if (file.link) {
                    // 回滚必须删除已建的软连接；lstat 不跟目标，断链也能识别。
                    if (info?.isSymbolicLink())
                        unlinkSync(path);
                }
                else if (info?.isFile() && readFileSync(path).equals(file.content))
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
// The last bundled UI skill trees are immutable migration baselines. A later
// release of the user skill must not redefine which old files are safe to retire.
const legacyUiDigests = {
    "frontend-design": "d55d581490111ef10d26da1a769e6ac863094ea6809423578617d8431d793fd1",
    "sap-fiori-guidelines": "99aac24c775157b759336936f987ba04526d9ddddccbd907de6b0e385ba61c8e",
    "ui-craft-dense-dashboard": "500e9c8e6b4f7a465d913e25d4485f2d8745b7f466d06b41bcb8226197fb736c",
    "web-design-guidelines": "d05899b95f9488a517137fd9b7596ebdaa08542ab42f82f45147ba0ca6f7c86e",
};
const legacyHost = {
    ".agents/skills": "codex", ".codex/skills": "codex", ".claude/skills": "claude-code",
    ".cursor/skills": "cursor", ".opencode/skills": "opencode", ".github/skills": "copilot",
    ".gemini/skills": "gemini", ".grok/skills": "grok",
};
// Project-level skill trees renamed in the fx- namespace migration. The digests are
// immutable baselines: only an unmodified copy of the last old tree may be retired.
const legacyProjectSkills = {
    "doc-style": "6afbe30f287d6bca1d83b4d5287de12bf9217dc361432a8f5c3da6c80bc3b487",
    "fxcode-team": "07d5202c8d369400fc41cddd90a3badd9edbc00a792d3148bd3e30d720c6cd66",
    "fxcode-dispatch": "3deb10f99cdef7644e8114bd71d474d89b01e791c058f345c7c7a87004f0e2b4",
};
function unsafeParent(root, name) {
    for (let path = dirname(join(root, name)); path !== root; path = dirname(path)) {
        const info = fileInfo(path);
        if (info && !info.isDirectory())
            return true;
    }
    return false;
}
function verifyParents(root, names) {
    const unsafe = names.find((name) => unsafeParent(root, name));
    if (unsafe)
        throw new Error(`项目路径的上级不是实体目录，请核对：${unsafe}`);
}
function legacyContents(body, digest) {
    if (!fileInfo(body)?.isDirectory())
        return undefined;
    const names = readdirSync(body, { recursive: true, encoding: "utf8" })
        .map((name) => name.split(sep).join("/")).sort();
    const entries = [];
    for (const name of names) {
        const path = join(body, name);
        const info = lstatSync(path);
        if (!info.isDirectory() && !info.isFile())
            return undefined;
        entries.push([name, info.isDirectory() ? "dir" : createHash("sha256").update(readFileSync(path)).digest("hex")]);
    }
    return createHash("sha256").update(JSON.stringify(entries)).digest("hex") === digest ? names : undefined;
}
function migrateUiSkills(root, check) {
    const removed = [];
    const retained = [];
    for (const [skill, digest] of Object.entries(legacyUiDigests)) {
        const bodyName = `${projectFolder}/skills/${skill}`;
        const body = join(root, bodyName);
        const bodySafe = !unsafeParent(root, bodyName);
        const entries = bodySafe ? legacyContents(body, digest) : undefined;
        let keepBody = false;
        let ownedEntry = false;
        for (const host of skillHostDirs) {
            const name = `${host}/${skill}`;
            if (unsafeParent(root, name)) {
                retained.push({ name, reason: "unknown-parent" });
                keepBody = true;
                continue;
            }
            const path = join(root, name);
            const info = fileInfo(path);
            if (!info)
                continue;
            const expected = info.isSymbolicLink() ? linkMatches(path, relative(dirname(path), body)) :
                Boolean(process.platform === "win32" && entries && info.isFile() &&
                    readFileSync(path).equals(readFileSync(join(body, "SKILL.md"))));
            if (!expected || !entries || !legacyHost[host] || !hasSharedSkill(legacyHost[host], skill)) {
                retained.push({ name, reason: !expected ? "unknown-entry" : !entries ? "changed-body" : "no-shared-replacement" });
                keepBody = true;
                continue;
            }
            ownedEntry = true;
            if (!check)
                unlinkSync(path);
            removed.push(name);
        }
        if (!bodySafe || fileInfo(body)) {
            if (keepBody || !ownedEntry || !entries) {
                retained.push({ name: bodyName, reason: !entries ? "changed-body" : keepBody ? "entry-retained" : "unknown-origin" });
            }
            else {
                if (!check) {
                    for (const name of entries.reverse()) {
                        const path = join(body, name);
                        if (lstatSync(path).isDirectory())
                            rmdirSync(path);
                        else
                            unlinkSync(path);
                    }
                    rmdirSync(body);
                }
                removed.push(bodyName);
            }
        }
    }
    return { removed, retained };
}
function migrateProjectSkills(root, check) {
    const removed = [];
    const retained = [];
    for (const [skill, digest] of Object.entries(legacyProjectSkills)) {
        const bodyName = `${projectFolder}/skills/${skill}`;
        const body = join(root, bodyName);
        const bodyExists = Boolean(fileInfo(body));
        const bodySafe = !unsafeParent(root, bodyName);
        const entries = bodySafe ? legacyContents(body, digest) : undefined;
        let keepBody = false;
        for (const host of skillHostDirs) {
            const name = `${host}/${skill}`;
            if (unsafeParent(root, name)) {
                retained.push({ name, reason: "unknown-parent" });
                keepBody = true;
                continue;
            }
            const path = join(root, name);
            const info = fileInfo(path);
            if (!info)
                continue;
            const expected = info.isSymbolicLink() && linkMatches(path, relative(dirname(path), body));
            if (!expected) {
                retained.push({ name, reason: "unknown-entry" });
                keepBody = true;
                continue;
            }
            if (bodyExists && !entries) {
                retained.push({ name, reason: "changed-body" });
                keepBody = true;
                continue;
            }
            if (!check)
                unlinkSync(path);
            removed.push(name);
        }
        if (!bodyExists)
            continue;
        if (keepBody || !entries) {
            retained.push({ name: bodyName, reason: !entries ? "changed-body" : "entry-retained" });
        }
        else {
            if (!check) {
                for (const name of entries.reverse()) {
                    const path = join(body, name);
                    if (lstatSync(path).isDirectory())
                        rmdirSync(path);
                    else
                        unlinkSync(path);
                }
                rmdirSync(body);
            }
            removed.push(bodyName);
        }
    }
    return { removed, retained };
}
function migrateSkills(root, check) {
    const ui = migrateUiSkills(root, check);
    const project = migrateProjectSkills(root, check);
    return {
        removed: [...ui.removed, ...project.removed],
        retained: [...ui.retained, ...project.retained],
    };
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
    const candidates = uninstallCandidates(root, version);
    verifyParents(root, candidates.map(({ name }) => name));
    const skillMigration = migrateSkills(root, check);
    for (const file of candidates) {
        const path = join(root, file.name);
        const info = fileInfo(path);
        // Windows 退化副本是实体文件，按文件内容识别；其余只认软连接。
        if (file.link) {
            // 断链或文件类型不符也记录为 changed，不让残留隐形。
            if (!info?.isSymbolicLink() && !(process.platform === "win32" && info?.isFile())) {
                if (info)
                    skipped.push({ name: file.name, reason: "changed" });
                continue;
            }
        }
        else if (!info?.isFile())
            continue;
        const matches = file.link
            ? info.isSymbolicLink() ? linkMatches(path, file.link) : readFileSync(path).equals(file.content)
            : readFileSync(path).equals(file.content);
        if (matches) {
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
    for (const dir of [...new Set(check ? [] : directories)].sort((a, b) => b.length - a.length)) {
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
        skillMigration,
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
    if (!fileInfo(join(root, projectFolder, "install.json"))?.isFile())
        throw new Error("项目缺少安装记录，无法升级。");
    const owned = installerOwnedFiles(root, version);
    verifyParents(root, [...owned.map(({ name }) => name), ...retiredFiles]);
    const skillMigration = migrateSkills(root, check);
    for (const file of owned) {
        const path = join(root, file.name);
        const info = fileInfo(path);
        const desired = file.link ? undefined : file.content;
        if (file.link) {
            if (info?.isSymbolicLink() && linkMatches(path, file.link)) {
                reused.push(file.name);
                continue;
            }
            if (!info) {
                if (!check) {
                    makeDirectory(dirname(path), []);
                    try {
                        symlinkSync(file.link, path, "junction");
                    }
                    catch {
                        writeFileSync(path, file.content, { flag: "wx", mode: 0o644 });
                    }
                }
                missing.push(file.name);
                continue;
            }
            // 软连接指向错误目标或实体文件：Windows 保留文件按内容覆盖，其他平台改为正确软连接。
            if (!check) {
                if (process.platform === "win32" && info.isFile())
                    writeFileSync(path, file.content, { mode: info.mode });
                else {
                    unlinkSync(path);
                    symlinkSync(file.link, path, "junction");
                }
            }
            updated.push(file.name);
            continue;
        }
        if (!info?.isFile()) {
            // 新版本新增的规范文件直接补齐。旧版本安装后新文件不存在属预期。
            if (!check) {
                makeDirectory(dirname(path), []);
                writeFileSync(path, desired, { flag: "wx", mode: file.executable ? 0o755 : 0o644 });
            }
            missing.push(file.name);
            continue;
        }
        if (readFileSync(path).equals(desired)) {
            reused.push(file.name);
            continue;
        }
        if (!check) {
            makeDirectory(dirname(path), []);
            writeFileSync(path, desired, { mode: info.mode });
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
    staleGlobalHint(hints);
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
        skillMigration,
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
            global: { type: "boolean" }, skill: { type: "string", multiple: true }, adopt: { type: "boolean" },
            agent: { type: "string" }, "git-hook": { type: "boolean" }, check: { type: "boolean" }, help: { type: "boolean" },
            center: { type: "string" }, "center-project": { type: "string" }, uninstall: { type: "boolean" }, upgrade: { type: "boolean" },
        },
        allowPositionals: true,
    });
    const choice = parsed.values.agent;
    if (parsed.values.help) {
        console.log(`用法：install.sh [项目目录] [--agent <${codingAgents.join("|")}|none>] [--git-hook] [--uninstall] [--upgrade] [--check] [--center <url> [--center-project <id>]]`);
        console.log("用户级：install.sh --global --agent <宿主> [--skill <名称>] [--upgrade] [--adopt] [--check]");
        return;
    }
    if (parsed.values.global) {
        if (!choice || choice === "none")
            throw new Error("用户级技能操作需要指定宿主。");
        if (parsed.positionals.length || parsed.values["git-hook"] || parsed.values.uninstall ||
            parsed.values.center || parsed.values["center-project"])
            throw new Error("用户级操作不接受项目参数。");
        if (parsed.values.adopt && !parsed.values.skill?.length)
            throw new Error("接管已有技能时请指定技能名。");
        const report = runSharedSkills(packageRoot, choice, parsed.values.skill ?? [], !!parsed.values.upgrade, !!parsed.values.check, !!parsed.values.adopt);
        console.log(JSON.stringify(report, null, 2));
        if (report.conflicts.length)
            process.exitCode = 1;
        return;
    }
    if (parsed.values.skill || parsed.values.adopt)
        throw new Error("--skill 和 --adopt 仅适用于用户级操作。");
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
    staleGlobalHint(hints);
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
