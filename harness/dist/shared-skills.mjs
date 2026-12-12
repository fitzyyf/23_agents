import { createHash } from "node:crypto";
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { codingAgents } from "./detect.mjs";
// 全局技能 = 安装包里全部技能。同名一律直接覆盖，不做本地修改保护。
const renamedSkills = {
    "fx-spec": "fxcode-spec",
    "fx-ui": "ui-design-system",
    "fx-deconstruct": "deconstruct",
    "fx-user-manual": "user-manual",
    "fx-e2e-test": "e2e-qa",
    "fx-team": "fxcode-team",
    "fx-dispatch": "fxcode-dispatch",
    "fx-write-style": "doc-style",
};
const marker = ".fxcode-managed.json";
const packageRoot = fileURLToPath(new URL("../../", import.meta.url));
const stat = (path) => lstatSync(path, { throwIfNoEntry: false });
function hostDirectory(agent, home) {
    if (!codingAgents.includes(agent))
        throw new Error(`宿主缺少已验证的用户级技能目录：${agent}`);
    const host = join(home, agent === "claude-code" ? ".claude" : ".agents");
    const skills = join(host, "skills");
    for (const path of [host, skills]) {
        const info = stat(path);
        if (info && !info.isDirectory())
            throw new Error(`用户技能路径含链接或非目录项：${path}`);
    }
    return skills;
}
function contents(root, managed) {
    if (!stat(root)?.isDirectory())
        throw new Error(`技能目录含未知链接或非目录项：${root}`);
    const result = Object.create(null);
    function scan(path, prefix) {
        for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) {
            const key = prefix + entry.name;
            const item = join(path, entry.name);
            if (key === marker && managed)
                continue;
            if (key === marker)
                throw new Error(`安装包含保留文件：${item}`);
            if (entry.isDirectory()) {
                result[key + "/"] = "dir";
                scan(item, key + "/");
            }
            else if (entry.isFile()) {
                const digest = createHash("sha256").update(readFileSync(item)).digest("hex");
                const executable = process.platform !== "win32" && (lstatSync(item).mode & 0o111) !== 0;
                result[key] = executable ? "exec:" + digest : digest;
            }
            else {
                throw new Error(`技能包含未知链接或特殊文件：${item}`);
            }
        }
    }
    scan(root, "");
    return result;
}
/** 安装包内全部技能：顶层带 SKILL.md 的目录，以及 pstack 分组下的子技能。 */
function catalog(root) {
    const source = join(root, "skills");
    const names = new Map();
    for (const entry of readdirSync(source, { withFileTypes: true })) {
        if (!entry.isDirectory())
            continue;
        const path = join(source, entry.name);
        if (stat(join(path, "SKILL.md"))?.isFile()) {
            names.set(entry.name, path);
            continue;
        }
        if (!entry.name.startsWith("pstack"))
            continue;
        for (const child of readdirSync(path, { withFileTypes: true })) {
            const nested = join(path, child.name);
            if (child.isDirectory() && stat(join(nested, "SKILL.md"))?.isFile())
                names.set(child.name, nested);
        }
    }
    return names;
}
function identical(left, right) {
    return Object.keys(left).length === Object.keys(right).length &&
        Object.keys(left).every(key => Object.hasOwn(right, key) && left[key] === right[key]);
}
// 旧名副本直接删除，再按新名安装。不判断归属记录和内容，避免留下静默残留的旧名技能。
function removeLegacyCopy(dest, skill, check) {
    const legacy = renamedSkills[skill];
    if (!legacy)
        return undefined;
    const paths = [legacy, ".fxcode-lock-" + legacy].map((name) => join(dest, name)).filter((path) => stat(path));
    if (!paths.length)
        return undefined;
    if (!check)
        for (const path of paths)
            rmSync(path, { recursive: true, force: true });
    return legacy;
}
/** 同名直接覆盖：内容一致时复用，其余情况（含本地修改、外部副本、软链）一律重写。 */
function inspect(target, desired) {
    const info = stat(target);
    if (!info)
        return "installed";
    if (info.isDirectory() && identical(contents(target, true), desired))
        return "reused";
    return "replaced";
}
/** Check whether this host can use the same complete skill, including scripts and references. */
export function hasSharedSkill(agent, name, root = packageRoot, home = homedir()) {
    try {
        const source = catalog(root).get(name);
        if (!source)
            return false;
        return inspect(join(hostDirectory(agent, home), name), contents(source, false)) === "reused";
    }
    catch {
        return false;
    }
}
/** Install, preview or overwrite user skills. 默认覆盖安装包内全部技能，每个完成目录带归属记录。 */
export function runSharedSkills(root, agent, selected, check, home = homedir()) {
    const dest = hostDirectory(agent, home);
    const sources = catalog(root);
    const names = [...new Set(selected.length ? selected : [...sources.keys()])];
    const renamedFrom = (name) => Object.entries(renamedSkills).find(([, old]) => old === name)?.[0];
    for (const name of names) {
        if (sources.has(name))
            continue;
        const current = renamedFrom(name);
        throw new Error(current ? `技能已改名：${name} → ${current}。请使用新名。` : `未知或项目专用技能：${name}`);
    }
    const hostFolder = relative(home, dest).split(sep).join("/") + "/";
    const report = {
        scope: "global", agent, check, installed: [], updated: [],
        reused: [], planned: [], removed: [],
        conflicts: [],
    };
    for (const skill of names) {
        const source = sources.get(skill);
        const target = join(dest, skill);
        const lock = join(dest, ".fxcode-lock-" + skill);
        let locked = false;
        let stage;
        let backup;
        try {
            const desired = contents(source, false);
            if (!Object.hasOwn(desired, "SKILL.md"))
                throw new Error("安装包缺少技能正文");
            if (stat(lock))
                throw new Error(`发现进行中或中断的写入，请核对 ${lock}`);
            const legacy = removeLegacyCopy(dest, skill, check);
            if (legacy) {
                report.removed.push(hostFolder + legacy);
                if (check) {
                    report.planned.push(skill);
                    continue;
                }
            }
            const outcome = inspect(target, desired);
            if (outcome === "reused" || check) {
                (outcome === "reused" ? report.reused : report.planned).push(skill);
                continue;
            }
            mkdirSync(dest, { recursive: true });
            mkdirSync(lock);
            locked = true;
            stage = mkdtempSync(join(lock, "new-"));
            cpSync(source, stage, { recursive: true });
            if (!identical(contents(stage, false), desired))
                throw new Error("暂存技能与安装包内容不同");
            writeFileSync(join(stage, marker), JSON.stringify({ owner: "fxcode", skill, files: desired }), { flag: "wx" });
            if (outcome === "replaced") {
                const old = join(lock, "previous");
                renameSync(target, old);
                backup = old;
            }
            renameSync(stage, target);
            stage = undefined;
            if (backup) {
                rmSync(backup, { recursive: true });
                backup = undefined;
            }
            (outcome === "installed" ? report.installed : report.updated).push(skill);
        }
        catch (error) {
            report.conflicts.push({ skill, reason: error instanceof Error ? error.message : String(error) });
        }
        finally {
            if (backup && !stat(target)) {
                renameSync(backup, target);
                backup = undefined;
            }
            if (locked && !backup) {
                if (stage)
                    rmSync(stage, { recursive: true, force: true });
                rmSync(lock, { recursive: true });
            }
        }
    }
    return report;
}
