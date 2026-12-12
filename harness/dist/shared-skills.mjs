import { createHash } from "node:crypto";
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { codingAgents } from "./detect.mjs";
export const sharedUiSkills = ["frontend-design", "sap-fiori-guidelines", "ui-craft-dense-dashboard", "fx-ui", "web-design-guidelines"];
const sharedGeneralSkills = ["fx-log"];
const defaults = ["fx-spec", ...sharedUiSkills, ...sharedGeneralSkills];
const standalone = [...defaults, "fx-deconstruct", "fx-user-manual", "fx-e2e-test"];
const renamedSkills = {
    "fx-spec": "fxcode-spec",
    "fx-ui": "ui-design-system",
    "fx-deconstruct": "deconstruct",
    "fx-user-manual": "user-manual",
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
function catalog(root) {
    const source = join(root, "skills");
    const names = new Map(standalone.map(name => [name, join(source, name)]));
    const group = join(source, "pstack");
    for (const entry of readdirSync(group, { withFileTypes: true })) {
        const path = join(group, entry.name);
        if (entry.isDirectory() && stat(join(path, "SKILL.md"))?.isFile())
            names.set(entry.name, path);
    }
    return names;
}
function identical(left, right) {
    return Object.keys(left).length === Object.keys(right).length &&
        Object.keys(left).every(key => Object.hasOwn(right, key) && left[key] === right[key]);
}
// An installed skill may still use the name shipped before the fx- namespace migration.
// Rename only a clean managed copy or a byte-identical external copy; keep local edits in place.
function migrateLegacyName(dest, skill, desired, upgrade, check) {
    const legacy = renamedSkills[skill];
    if (!legacy)
        return undefined;
    const target = join(dest, skill);
    const old = join(dest, legacy);
    const current = stat(old);
    if (stat(target) || !current)
        return undefined;
    if (!current.isDirectory())
        throw new Error(`旧名技能是外部链接或非目录项：${legacy}`);
    if (stat(join(dest, ".fxcode-lock-" + legacy)))
        throw new Error(`旧名技能存在进行中或中断的写入：${legacy}`);
    const record = join(old, marker);
    const contentsNow = contents(old, true);
    if (!stat(record)) {
        if (!identical(contentsNow, desired))
            throw new Error(`旧名技能与安装包不同，保留原目录：${legacy}`);
        if (!check)
            renameSync(old, target);
        return "migrated";
    }
    if (!stat(record)?.isFile())
        throw new Error(`旧名技能归属记录无效：${legacy}`);
    const saved = JSON.parse(readFileSync(record, "utf8"));
    if (!saved || saved.owner !== "fxcode" || saved.skill !== legacy || !saved.files || typeof saved.files !== "object" || Array.isArray(saved.files)) {
        throw new Error(`旧名技能归属记录无效：${legacy}`);
    }
    if (!identical(contentsNow, saved.files))
        throw new Error(`保留旧名技能的本地修改：${legacy}`);
    if (!upgrade && !check && !identical(contentsNow, desired))
        throw new Error(`旧名技能版本较旧，请使用共用技能升级：${legacy}`);
    if (!check) {
        renameSync(old, target);
        writeFileSync(join(target, marker), JSON.stringify({ owner: "fxcode", skill, files: saved.files }));
    }
    return "migrated";
}
function inspect(target, skill, desired, upgrade, adopt) {
    if (!stat(target)) {
        if (upgrade)
            throw new Error("共用技能尚未安装");
        return "installed";
    }
    if (!stat(target)?.isDirectory())
        throw new Error("同名入口是外部链接或非目录项");
    const record = join(target, marker);
    const meta = stat(record);
    const current = contents(target, true);
    if (!meta) {
        const matches = identical(current, desired);
        if (adopt && matches)
            return "adopted";
        if (matches)
            return "reused";
        throw new Error("外部副本与安装包不同，保留原目录");
    }
    if (!meta.isFile())
        throw new Error("技能归属记录无效");
    const saved = JSON.parse(readFileSync(record, "utf8"));
    if (!saved || saved.owner !== "fxcode" || saved.skill !== skill || !saved.files || typeof saved.files !== "object" || Array.isArray(saved.files)) {
        throw new Error("技能归属记录无效");
    }
    if (!identical(current, saved.files)) {
        const changed = [...new Set([...Object.keys(current), ...Object.keys(saved.files)])]
            .filter(key => current[key] !== saved.files[key]);
        throw new Error(`保留本地修改：${changed.join("、")}`);
    }
    if (identical(current, desired))
        return "reused";
    if (!upgrade)
        throw new Error("已有其他受管版本，请使用共用技能升级");
    return "updated";
}
/** Check whether this host can use the same complete skill, including scripts and references. */
export function hasSharedSkill(agent, name, root = packageRoot, home = homedir()) {
    try {
        const source = catalog(root).get(name);
        if (!source)
            return false;
        return inspect(join(hostDirectory(agent, home), name), name, contents(source, false), false, false) === "reused";
    }
    catch {
        return false;
    }
}
/** Install, preview or upgrade selected user skills. Each completed directory carries its own ownership record. */
export function runSharedSkills(root, agent, selected, upgrade, check, adopt = false, home = homedir()) {
    if (adopt && !selected.length)
        throw new Error("接管共用技能时必须指定名称");
    const dest = hostDirectory(agent, home);
    const sources = catalog(root);
    const managed = (name) => {
        const legacy = renamedSkills[name];
        return [name, ...(legacy ? [legacy] : [])].some((candidate) => Boolean(stat(join(dest, ".fxcode-lock-" + candidate))) ||
            (stat(join(dest, candidate))?.isDirectory() && Boolean(stat(join(dest, candidate, marker)))));
    };
    const names = [...new Set(selected.length ? selected : upgrade ? [...sources.keys()].filter(managed) : defaults)];
    for (const name of names)
        if (!sources.has(name))
            throw new Error(`未知或项目专用技能：${name}`);
    const report = {
        scope: "global", agent, check, installed: [], updated: [], adopted: [],
        migrated: [], reused: [], planned: [],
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
            if (migrateLegacyName(dest, skill, desired, upgrade, check)) {
                report.migrated.push(skill);
                if (check) {
                    report.planned.push(skill);
                    continue;
                }
            }
            const outcome = inspect(target, skill, desired, upgrade, adopt);
            if (outcome === "reused" || check) {
                (outcome === "reused" ? report.reused : report.planned).push(skill);
                continue;
            }
            mkdirSync(dest, { recursive: true });
            mkdirSync(lock);
            locked = true;
            const current = inspect(target, skill, desired, upgrade, adopt);
            if (current === "reused") {
                report.reused.push(skill);
                continue;
            }
            stage = mkdtempSync(join(lock, "new-"));
            cpSync(source, stage, { recursive: true });
            if (!identical(contents(stage, false), desired))
                throw new Error("暂存技能与安装包内容不同");
            writeFileSync(join(stage, marker), JSON.stringify({ owner: "fxcode", skill, files: desired }), { flag: "wx" });
            if (current !== "installed") {
                const old = join(lock, "previous");
                renameSync(target, old);
                backup = old;
                if (inspect(old, skill, desired, upgrade, adopt) !== current)
                    throw new Error("写入期间技能有变化");
            }
            renameSync(stage, target);
            stage = undefined;
            if (backup) {
                rmSync(backup, { recursive: true });
                backup = undefined;
            }
            report[current].push(skill);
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
