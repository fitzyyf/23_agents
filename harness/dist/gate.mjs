import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, rmdirSync, utimesSync, writeFileSync, } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { gzipSync, gunzipSync } from "node:zlib";
import { HOOK_EVENTS, HOOK_HOSTS, UnparsedPatch, hookAdvice, hookBlock, hookDenial, hookEdit, hookHost, hookPayload, hookShell, } from "./hook-protocol.mjs";
import { report } from "./center.mjs";
const ROOT = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), ".."));
const CONFIG = ".fxcode/task.json";
const GATE = ".fxcode/gate.mjs";
const HOOK_PROTOCOL = ".fxcode/hook-protocol.mjs";
const REPORTER = ".fxcode/test-reporter.mjs";
const CONTRACT = ".fxcode/CONTRACT.md";
const STAGES = ["p1", "p2", "p3", "p4", "p4a", "p5", "p6", "p7", "p8"];
const RESPONSIBLE = [
    "总管、领域专家", "总管", "系统架构师",
    "系统架构师", "前端开发", "系统架构师（有待裁决项时御零使确认）", "后端开发 或 前端开发",
    "端到端测试", "御零使",
];
const ATTESTATIONS = { p5: "approver", p8: "signed_by" };
// P6 is proven by test evidence, so task.json registers no documents for it.
const EVIDENCE_STAGES = ["p6"];
// Keys that only exist in the ten-stage task.json layout (old P8 and P9 merged into P7, old P10 became P8).
const LEGACY_ARTIFACTS = ["p9", "p10"];
const LEGACY_CHECKS = ["p8", "p9"];
const CASE_PATTERN = /^AC-[0-9]+$/u;
const PENDING_PATTERN = /^待裁决[：:]\s*([0-9]+)\s*$/gmu;
const FEATURE_PATTERN = /^F-[0-9]+-[a-z0-9-]+$/u;
const OUTCOMES = ["pass", "fail", "error", "skip"];
function requireCondition(condition, message) {
    if (!condition)
        throw new Error(message);
}
function hasMember(items, value) {
    return items.some((item) => item === value);
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function object(value, message) {
    requireCondition(isRecord(value), message);
    return value;
}
function errorMessage(error) {
    return error instanceof Error ? error.message : "发生未知错误";
}
function isAttestationStage(stage) {
    return Object.hasOwn(ATTESTATIONS, stage);
}
function projectPath(name) {
    const segments = name.split("/");
    requireCondition(!isAbsolute(name) && !/[\\:\u0000]/u.test(name)
        && segments.every((part) => part.length > 0 && part !== ".." && part !== "."), `无效项目路径：${name}`);
    let current = ROOT;
    for (const segment of segments) {
        current = join(current, segment);
        const stat = lstatSync(current, { throwIfNoEntry: false });
        requireCondition(!stat?.isSymbolicLink(), `路径含符号链接：${name}`);
    }
    return current;
}
function isFile(path) {
    return lstatSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}
function readObject(path, label) {
    requireCondition(isFile(path), `缺少文件：${label}`);
    try {
        const parsed = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/u, ""));
        return object(parsed, "JSON 内容必须是对象");
    }
    catch {
        throw new Error(`无法读取 JSON 对象：${label}`);
    }
}
function fileDigest(path) {
    return createHash("sha256").update(readFileSync(path)).digest("hex");
}
function snapshot(names, allowMissing = false) {
    return Object.fromEntries(Array.from(names, (name) => {
        const path = projectPath(name);
        if (allowMissing && !existsSync(path))
            return [name, null];
        requireCondition(isFile(path), `缺少文件：${name}`);
        return [name, fileDigest(path)];
    }));
}
function paths(value) {
    requireCondition(Array.isArray(value) && value.length > 0 && value.every((name) => typeof name === "string"), "文件清单必须是非空路径数组");
    for (const name of value)
        projectPath(name);
    return value;
}
function relativeProject(path) {
    const result = relative(ROOT, path).split(sep).join("/");
    projectPath(result);
    return result;
}
function store(path, record) {
    const parent = dirname(path);
    mkdirSync(parent, { recursive: true });
    const temporary = mkdtempSync(join(parent, ".write-"));
    try {
        const pending = join(temporary, "record.json");
        writeFileSync(pending, `${JSON.stringify({ ...record, time: new Date().toISOString() })}\n`, { encoding: "utf8", flag: "wx", mode: 0o600 });
        renameSync(pending, path);
    }
    finally {
        rmSync(join(temporary, "record.json"), { force: true });
        rmSync(temporary, { recursive: true, force: true });
    }
}
function git(...args) {
    const result = spawnSync("git", args, { cwd: ROOT, windowsHide: true });
    requireCondition(result.status === 0, `Git 检查失败：${args[0]}`);
    return result.stdout;
}
/** Read the registered scenario outputs independently of the source inputs. */
function scenariosFor(configuration) {
    const records = configuration.scenarios;
    requireCondition(Array.isArray(records) && records.length > 0, "请迁移 checks.p7.scenarios：为每个场景登记 id、types、cases 和独立的 HTML report 路径");
    const ids = new Set();
    const reports = new Set();
    return records.map((record) => {
        const { id, types, cases, report } = object(record, "场景配置必须为对象");
        requireCondition(typeof id === "string" && id.trim() && !ids.has(id), "场景编号为空或重复");
        requireCondition(Array.isArray(types) && types.length > 0 && types.length === new Set(types).size
            && types.every((type) => type === "functional" || type === "performance"), "场景测试类型无效或重复");
        requireCondition(Array.isArray(cases) && cases.length > 0 && cases.every((item) => typeof item === "string" && item.trim())
            && new Set(cases).size === cases.length, "场景用例清单无效或重复");
        requireCondition(typeof report === "string" && /\.html$/iu.test(report), "场景报告必须是 HTML 路径");
        projectPath(report);
        const key = report.normalize("NFC").toLowerCase();
        requireCondition(!reports.has(key), "每个场景应使用独立的 HTML 报告路径");
        ids.add(id);
        reports.add(key);
        return { id, types, cases, report };
    });
}
function reportVersion(name) {
    const stat = lstatSync(projectPath(name), { bigint: true, throwIfNoEntry: false });
    if (!stat)
        return undefined;
    requireCondition(stat.isFile() && stat.nlink === 1n, `场景报告须为独立的普通文件：${name}`);
    return `${stat.ino}/${stat.mtimeNs}/${stat.ctimeNs}`;
}
function runTests(command, scenarios = "", timeoutSeconds = 120) {
    requireCondition(Array.isArray(command) && command.length > 0 && command.every((arg) => typeof arg === "string" && arg), "测试命令必须是非空 argv 数组");
    requireCondition(Number.isInteger(timeoutSeconds) && timeoutSeconds > 0 && timeoutSeconds <= 2_147_483, "timeoutSeconds 必须为有效正整数秒数");
    const directory = mkdtempSync(join(tmpdir(), "harness-result-"));
    const report = join(directory, "result.json");
    try {
        const [executable, ...args] = command;
        const result = spawnSync(executable, args, {
            cwd: ROOT, env: { ...process.env, HARNESS_REPORT: report, HARNESS_SCENARIOS: scenarios },
            stdio: ["ignore", "ignore", "ignore"], timeout: timeoutSeconds * 1000, windowsHide: true, killSignal: "SIGKILL",
        });
        if (result.error && "code" in result.error && result.error.code === "ETIMEDOUT") {
            throw new Error(`项目测试超过 ${timeoutSeconds} 秒`);
        }
        requireCondition(!result.error && result.status !== null, "无法运行项目测试。请检查入口和运行环境");
        requireCondition(isFile(report), "测试未生成报告。请直接运行项目测试命令排查");
        const { cases: records } = readObject(report, "测试报告");
        requireCondition(Array.isArray(records) && records.length > 0, "测试报告没有执行用例");
        const cases = new Map();
        for (const item of records) {
            const { id, outcome } = object(item, "测试结果不是对象");
            requireCondition(typeof id === "string" && id && !cases.has(id), "测试标识无效或重复");
            requireCondition(hasMember(OUTCOMES, outcome), "测试结果无效");
            cases.set(id, outcome);
        }
        return { code: result.status, cases };
    }
    finally {
        rmSync(directory, { recursive: true, force: true });
    }
}
function canonicalTarget(path) {
    const trailing = [];
    let current = path;
    while (!existsSync(current)) {
        trailing.unshift(basename(current));
        const parent = dirname(current);
        requireCondition(parent !== current, "项目文件没有可访问的父目录");
        current = parent;
    }
    return join(realpathSync(current), ...trailing);
}
function editedPaths(edit) {
    try {
        const workdir = edit.cwd ? resolve(ROOT, edit.cwd) : ROOT;
        return new Set(edit.paths.map((name) => relativeProject(canonicalTarget(resolve(workdir, name)))));
    }
    catch {
        throw new Error("Hook 无法安全确定项目内的编辑位置");
    }
}
function overlaps(left, right) {
    for (const value of right)
        if (left.has(value))
            return true;
    return false;
}
/** Validate and manage a feature's project-local phase and test evidence. */
class Gate {
    config = readObject(projectPath(CONFIG), CONFIG);
    feature;
    acceptance = new Map();
    sources = new Set();
    tests = new Set();
    constructor() {
        const { feature, acceptance } = this.config;
        requireCondition(typeof feature === "string" && FEATURE_PATTERN.test(feature), "功能编号无效");
        this.feature = feature;
        const entries = Object.entries(object(acceptance, "缺少验收条件"));
        requireCondition(entries.length > 0, "缺少验收条件");
        for (const [ac, value] of entries) {
            requireCondition(CASE_PATTERN.test(ac), `验收条件编号无效：${ac}`);
            const spec = object(value, `${ac} 测试配置无效`);
            requireCondition(typeof spec.case === "string" && spec.case, `${ac} 缺少测试标识`);
            const source = paths(spec.source);
            const tests = paths(spec.tests);
            this.acceptance.set(ac, { case: spec.case, source, tests, command: spec.command });
            for (const name of source)
                this.sources.add(name);
            for (const name of tests)
                this.tests.add(name);
        }
        requireCondition(!overlaps(this.sources, this.tests), "源码和测试路径重叠");
    }
    evidence(stage, name = "stage") {
        return projectPath(`.fxcode/evidence/${stage}/${this.feature}/${name}.json`);
    }
    requireCurrentLayout() {
        const artifacts = object(this.config.artifacts, "缺少阶段产物配置");
        const checks = isRecord(this.config.checks) ? this.config.checks : {};
        requireCondition(!LEGACY_ARTIFACTS.some((key) => Object.hasOwn(artifacts, key)) && !LEGACY_CHECKS.some((key) => Object.hasOwn(checks, key)), "task.json 仍是十阶段格式。原 artifacts.p8、p9 合并为 p7，原 p10 改为 p8；原 checks.p8、p9 合并为 checks.p7。见 CONTRACT.md 第 4.4 节");
        const roles = isRecord(this.config.roles) ? this.config.roles : {};
        requireCondition(!Object.hasOwn(roles, "reviewer"), "task.json 中 roles.reviewer 已改名为 roles.approver（P5 确认人，即御零使）。请改名后重试");
    }
    artifacts(stage) {
        this.requireCurrentLayout();
        if (EVIDENCE_STAGES.includes(stage))
            return [];
        return paths(object(this.config.artifacts, "缺少阶段产物配置")[stage]);
    }
    checkConfig(stage) {
        this.requireCurrentLayout();
        return object(object(this.config.checks, "缺少测试校验配置")[stage], `缺少 ${stage} 测试配置`);
    }
    phaseFiles() {
        const config = this.checkConfig("p7");
        const scenarios = config.scenarios === undefined ? [] : scenariosFor(config);
        return [...paths(config.inputs), ...scenarios.map((scenario) => scenario.report)];
    }
    verify(stage) {
        let previous = null;
        for (const current of STAGES.slice(0, STAGES.indexOf(stage) + 1)) {
            // P5 无 check 命令；待裁决为 0 时不产生证据，P6 直接绑定 P4a
            if (current === "p5" && !isFile(this.evidence("p5"))
                && this.pendingDecisions(this.artifacts("p5")) === 0) {
                continue;
            }
            const path = this.evidence(current);
            requireCondition(isFile(path), `缺少 ${current} 放行证据`);
            const record = readObject(path, `${current} 放行证据`);
            requireCondition(record.verdict === "pass" && record.previous === previous, `${current} 证据已失效`);
            if (current === "p6")
                for (const ac of this.acceptance.keys())
                    this.greenRecord(ac);
            const inputs = object(record.inputs, `${current} 缺少输入证据`);
            requireCondition(isDeepStrictEqual(snapshot(Object.keys(inputs)), inputs), `${current} 输入已变更`);
            previous = fileDigest(path);
        }
        requireCondition(previous !== null, "缺少阶段放行证据");
        return previous;
    }
    checkAttestor(stage, actor) {
        requireCondition(typeof actor === "string" && actor.trim(), `${stage} 缺少确认人`);
        if (stage === "p8")
            return;
        const { implementer, approver } = object(this.config.roles, "缺少角色配置");
        requireCondition(typeof implementer === "string" && implementer.trim() && typeof approver === "string"
            && approver.trim() && implementer.trim() !== approver.trim() && actor === approver, `${stage} 确认人须为 roles.approver 登记人（御零使），且不同于实现者`);
    }
    attest(stage, actor) {
        this.checkAttestor(stage, actor);
        const previous = this.verify(STAGES[STAGES.indexOf(stage) - 1]);
        const [artifact, ...attachments] = this.artifacts(stage);
        // M-9.6：确认人只能对着列明「待裁决：N」的合法报告确认
        if (stage === "p5")
            this.pendingDecisions([artifact, ...attachments]);
        const path = projectPath(artifact);
        requireCondition(artifact.endsWith(".json"), `${stage} 的确认文件必须是 JSON`);
        if (existsSync(path)) {
            const existing = readObject(path, artifact);
            requireCondition(["previous", "attachments", "time", ATTESTATIONS[stage]].every((key) => Object.hasOwn(existing, key)), `确认文件与现有文件冲突：${artifact}`);
        }
        store(path, {
            verdict: "pass", [ATTESTATIONS[stage]]: actor, previous, attachments: snapshot(attachments),
        });
        // P5 确认时同步落放行证据；此后 verify 按普通阶段校验该证据
        if (stage === "p5") {
            store(this.evidence("p5"), {
                verdict: "pass", previous, inputs: snapshot([CONFIG, GATE, CONTRACT, artifact, ...attachments]),
            });
        }
    }
    verifyAttestation(stage, artifacts, previous) {
        const [artifact, ...attachments] = artifacts;
        const data = readObject(projectPath(artifact), artifact);
        requireCondition(data.verdict === "pass", `${stage} 尚未通过`);
        this.checkAttestor(stage, data[ATTESTATIONS[stage]]);
        requireCondition(data.previous === previous && isDeepStrictEqual(data.attachments, snapshot(attachments)), `${stage} 确认对应旧版本。请重新确认`);
    }
    // M-9.6 P5 报告的「待裁决：N」行。N 为争议点与歧义点之和；N=0 时 P5 不需要人工确认。
    pendingDecisions(artifacts) {
        requireCondition(artifacts.length >= 2, "p5 产物须为确认文件加设计歧义报告");
        const report = artifacts[1];
        requireCondition(isFile(projectPath(report)), `缺少文件：${report}`);
        const counts = [...readFileSync(projectPath(report), "utf8").matchAll(PENDING_PATTERN)];
        requireCondition(counts.length === 1, `${report} 须有且只有一行「待裁决：N」`);
        return Number(counts[0][1]);
    }
    check(stage) {
        const index = STAGES.indexOf(stage);
        const previous = index === 0 ? null : this.verify(STAGES[index - 1]);
        const path = this.evidence(stage);
        const names = [CONFIG, GATE, CONTRACT];
        if (stage === "p6") {
            names.push(...this.sources);
            for (const ac of this.acceptance.keys())
                names.push(relativeProject(this.greenRecord(ac)));
            requireCondition(this.unitApplicable(), "p6 缺少已实现的源码");
            this.unitCheck();
            names.push(...this.tests, relativeProject(this.unitEvidence()));
        }
        else {
            requireCondition(stage !== "p5", "check p5 已移除：P5 由御零使 attest p5 确认；待裁决为 0 时无需确认，P6 直接绑定 P4a 证据");
            const artifacts = this.artifacts(stage);
            names.push(...artifacts);
            if (isAttestationStage(stage))
                this.verifyAttestation(stage, artifacts, previous);
        }
        const tested = stage === "p7" ? this.testPhase(stage, names) : {};
        const record = { verdict: "pass", previous, inputs: snapshot(names), ...tested };
        if (isFile(path)) {
            const existing = readObject(path, `${stage} 放行证据`);
            if (Object.entries(record).every(([key, value]) => isDeepStrictEqual(value, existing[key])))
                return;
        }
        store(path, record);
    }
    testPhase(stage, names) {
        const configuration = this.checkConfig(stage);
        const expected = object(configuration.cases, `${stage} 缺少用例配置`);
        requireCondition(Object.keys(expected).length === this.acceptance.size && [...this.acceptance.keys()].every((ac) => Object.hasOwn(expected, ac)), `${stage} 必须为每条 AC 配置测试用例`);
        const ids = [];
        for (const cases of Object.values(expected)) {
            requireCondition(Array.isArray(cases) && cases.length > 0 && cases.every((id) => typeof id === "string" && id), `${stage} 用例清单必须是非空数组`);
            ids.push(...cases);
        }
        names.push(...paths(configuration.inputs));
        const before = snapshot(names);
        const scenarios = scenariosFor(configuration);
        const covered = new Set(scenarios.flatMap((scenario) => scenario.cases));
        requireCondition(isDeepStrictEqual(covered, new Set(ids)), "场景用例必须完整覆盖已登记的验收用例");
        const reports = scenarios.map((scenario) => scenario.report);
        requireCondition(reports.every((path) => !names.includes(path)), "场景报告不得登记为测试输入或阶段产物");
        const versions = reports.map(reportVersion);
        const timeout = configuration.timeoutSeconds;
        requireCondition(timeout === undefined || typeof timeout === "number", "timeoutSeconds 必须为秒数");
        const { code, cases } = runTests(configuration.command, JSON.stringify(scenarios), timeout);
        for (const [index, path] of reports.entries()) {
            const version = reportVersion(path);
            requireCondition(version !== undefined && version !== versions[index], `本次测试未生成场景报告：${path}`);
            const html = readFileSync(projectPath(path), "utf8");
            requireCondition(!/\{\{(?:场景编号|测试类型|场景名称|通过／失败／证据不足|证据相对路径)\}\}/u.test(html), `场景报告仍含模板占位符：${path}`);
            requireCondition(/<html(?:\s[^>]*)?>/iu.test(html) && /<body(?:\s[^>]*)?>([\s\S]*?)<\/body>/iu.exec(html)?.[1]
                .replace(/<!--[\s\S]*?-->|<[^>]*>/gu, "").trim() && /<\/html>/iu.test(html), `场景报告缺少 HTML 正文：${path}`);
        }
        requireCondition(code === 0 && [...cases.values()].every((value) => value === "pass"), `${stage} 测试未全部通过`);
        requireCondition(ids.every((id) => cases.has(id)), `${stage} 缺少指定验收用例的结果`);
        requireCondition(isDeepStrictEqual(snapshot(names), before), "测试执行期间输入已变化");
        names.push(...reports);
        return { exit_code: code, cases: Object.fromEntries(cases), scenarios };
    }
    testCase(ac) {
        const spec = this.acceptance.get(ac);
        requireCondition(spec, `任务未声明 ${ac}`);
        return spec;
    }
    testInputs(ac) {
        return snapshot([CONFIG, GATE, REPORTER, ...this.testCase(ac).tests]);
    }
    redRecord(ac) {
        const p5 = this.verify("p5");
        const path = this.evidence("p6", `${ac}-red`);
        requireCondition(isFile(path), `${ac} 缺少红测试证据`);
        const record = readObject(path, `${ac} 红测试证据`);
        requireCondition(record.verdict === "fail" && record.p5 === p5, `${ac} 红证据已失效`);
        requireCondition(isDeepStrictEqual(record.inputs, this.testInputs(ac)), `${ac} 测试或配置已变化`);
        return { path, record };
    }
    greenRecord(ac) {
        const red = this.redRecord(ac);
        const path = this.evidence("p6", `${ac}-green`);
        requireCondition(isFile(path), `${ac} 缺少绿测试证据`);
        const record = readObject(path, `${ac} 绿测试证据`);
        requireCondition(record.verdict === "pass" && record.red === fileDigest(red.path), `${ac} 绿证据已失效`);
        requireCondition(isDeepStrictEqual(record.source, snapshot(this.testCase(ac).source)), `${ac} 实现已变化。请重跑绿测试`);
        return path;
    }
    tdd(phase, ac) {
        const p5 = this.verify("p5");
        const inputs = this.testInputs(ac);
        const spec = this.testCase(ac);
        const path = this.evidence("p6", `${ac}-${phase}`);
        rmSync(path, { force: true });
        const red = phase === "green" ? this.redRecord(ac) : undefined;
        const sources = snapshot(spec.source, phase === "red");
        const { code, cases } = runTests(spec.command);
        requireCondition(isDeepStrictEqual(inputs, this.testInputs(ac)) && p5 === this.verify("p5")
            && isDeepStrictEqual(sources, snapshot(spec.source, phase === "red")), "测试执行期间输入已变化");
        const record = { exit_code: code, p5, inputs, cases: Object.fromEntries(cases), source: sources };
        if (!red) {
            requireCondition(code === 1 && cases.get(spec.case) === "fail"
                && [...cases].every(([name, value]) => name === spec.case || value === "pass"), `${ac} 必须出现预期断言失败。执行错误、跳过或其他失败不算红`);
            store(path, { ...record, verdict: "fail" });
            return;
        }
        requireCondition(code === 0 && cases.has(spec.case) && [...cases.values()].every((value) => value === "pass"), `${ac} 测试未全部通过`);
        requireCondition(!isDeepStrictEqual(sources, red.record.source), `${ac} 实现与红测试时相同`);
        requireCondition(isDeepStrictEqual(red.record, readObject(red.path, `${ac} 红测试证据`)), `${ac} 红证据在测试执行期间已变化`);
        store(path, { ...record, verdict: "pass", red: fileDigest(red.path) });
    }
    beforePatch(changed) {
        requireCondition(![...changed].some((name) => name === ".fxcode/evidence" || name.startsWith(".fxcode/evidence/")), "证据由校验脚本写入");
        for (const [ac, spec] of this.acceptance) {
            if (!overlaps(changed, spec.source))
                continue;
            requireCondition(!overlaps(changed, this.tests), "实现与测试必须分开修改");
            this.redRecord(ac);
        }
        const REPORT_PATH = /^\.fxcode\/cards\/.*-report\.md$/u;
        if ([...changed].some((name) => REPORT_PATH.test(name)))
            this.unitCheck();
    }
    afterPatch(changed) {
        const registered = new Set([CONFIG, ...this.sources, ...this.tests]);
        for (const phase of STAGES) {
            for (const name of this.artifacts(phase))
                registered.add(name);
            if (phase === "p7") {
                for (const name of this.phaseFiles())
                    registered.add(name);
            }
        }
        if ([...changed].some((name) => !registered.has(name))) {
            return "补丁包含任务配置之外的路径。请核对任务卡和改动范围。";
        }
        if (overlaps(changed, this.sources))
            return "实现已修改。请运行对应 AC 的绿测试，再核对 P6。";
        return "";
    }
    precommit(staged) {
        const codeInputs = new Set([...this.sources, ...this.tests]);
        let required;
        for (const phase of STAGES) {
            const protectedInputs = phase === "p6" ? codeInputs : new Set(this.artifacts(phase));
            if (phase === "p7") {
                // Source and tests can receive ordinary commits once P6 passes.
                for (const name of this.phaseFiles()) {
                    if (!codeInputs.has(name))
                        protectedInputs.add(name);
                }
            }
            if (overlaps(staged, protectedInputs))
                required = phase;
        }
        if (!required)
            return;
        this.verify(required);
        const evidenceInputs = new Set([CONFIG, GATE, CONTRACT]);
        for (const phase of STAGES.slice(0, STAGES.indexOf(required) + 1)) {
            if (phase === "p6") {
                for (const name of [...codeInputs, REPORTER])
                    evidenceInputs.add(name);
            }
            else {
                for (const name of this.artifacts(phase))
                    evidenceInputs.add(name);
            }
            if (phase === "p7") {
                for (const name of this.phaseFiles())
                    evidenceInputs.add(name);
            }
        }
        for (const name of [...evidenceInputs].sort()) {
            let indexed;
            try {
                indexed = git("rev-parse", "--verify", `:${name}`).toString("utf8").trim();
            }
            catch {
                throw new Error(`暂存区缺少校验输入：${name}`);
            }
            const working = git("hash-object", "--no-filters", "--", projectPath(name)).toString("utf8").trim();
            requireCondition(indexed === working, `暂存内容与校验输入不同：${name}`);
        }
    }
    unitEvidence() {
        return projectPath(`.fxcode/evidence/unit/${this.feature}/stage.json`);
    }
    unitInputs() {
        return snapshot([CONFIG, GATE, REPORTER, ...this.tests, ...this.sources], true);
    }
    unitApplicable() {
        return [...this.sources].some((name) => existsSync(projectPath(name)));
    }
    unit() {
        const evidence = this.unitEvidence();
        rmSync(evidence, { force: true });
        try {
            this.runUnit(evidence);
        }
        catch (error) {
            rmSync(evidence, { force: true });
            throw error;
        }
    }
    runUnit(evidence) {
        const inputs = this.unitInputs();
        const commands = new Map();
        for (const [ac, spec] of this.acceptance) {
            const key = JSON.stringify(spec.command);
            const group = commands.get(key) ?? { command: spec.command, required: new Map() };
            group.required.set(ac, spec.case);
            commands.set(key, group);
        }
        const cases = new Map();
        const counts = { pass: 0, fail: 0, error: 0, skip: 0 };
        const problems = [];
        for (const { command, required } of commands.values()) {
            const acs = [...required.keys()].join("、");
            let run;
            try {
                run = runTests(command);
            }
            catch (error) {
                problems.push(`${acs} 无有效测试结果：${errorMessage(error)}`);
                for (const [ac, id] of required)
                    problems.push(`${ac} 缺少用例结果 ${JSON.stringify(id)}`);
                continue;
            }
            const { code, cases: result } = run;
            if (code !== 0)
                problems.push(`${acs} 的测试命令退出码为 ${code}`);
            for (const [ac, id] of required) {
                if (!result.has(id))
                    problems.push(`${ac} 缺少用例结果 ${JSON.stringify(id)}`);
            }
            for (const [name, value] of result) {
                counts[value]++;
                if (value !== "pass")
                    problems.push(`${JSON.stringify(name)}：${value}`);
                if (cases.has(name)) {
                    problems.push(`测试标识重复：${JSON.stringify(name)}`);
                    continue;
                }
                cases.set(name, value);
            }
        }
        const failed = counts.fail + counts.error;
        console.log(`单元测试用例：执行 ${counts.pass + failed}，通过 ${counts.pass}，未通过 ${failed}，跳过 ${counts.skip}`);
        requireCondition(problems.length === 0, problems.join("\n"));
        requireCondition(isDeepStrictEqual(inputs, this.unitInputs()), "测试执行期间输入已变化");
        store(evidence, {
            verdict: "pass", inputs, cases: Object.fromEntries(cases),
            host: process.env.FXCODE_HOST ?? "unknown",
            model: process.env.FXCODE_MODEL ?? "unknown",
        });
    }
    unitCheck() {
        if (!this.unitApplicable())
            return;
        const path = this.unitEvidence();
        requireCondition(isFile(path), "缺少单元测试证据。请运行 node .fxcode/gate.mjs unit");
        const record = readObject(path, "单元测试证据");
        requireCondition(record.verdict === "pass", "单元测试证据未通过");
        requireCondition(isDeepStrictEqual(record.inputs, this.unitInputs()), "单元测试证据已失效。请重新运行 node .fxcode/gate.mjs unit");
        const cases = object(record.cases, "单元测试证据缺少用例结果");
        requireCondition(Object.values(cases).every((value) => value === "pass"), "单元测试证据包含未通过或跳过的用例");
        for (const [ac, spec] of this.acceptance)
            requireCondition(cases[spec.case] === "pass", `${ac} 缺少单元测试通过记录`);
    }
    status() {
        try {
            this.requireCurrentLayout();
        }
        catch (error) {
            return `功能 ${this.feature}：${errorMessage(error)}。`;
        }
        let latest;
        for (const [index, stage] of STAGES.entries()) {
            try {
                this.verify(stage);
            }
            catch (error) {
                return `功能 ${this.feature}，最新有效阶段 ${latest ?? "无"}。下一步 ${stage}，主责 ${RESPONSIBLE[index]}。${errorMessage(error)}。`;
            }
            latest = stage;
        }
        return "P8 证据有效。按批准的发布和复盘流程办理。";
    }
}
function archiveEvidenceFile(name, cutoff, active) {
    const source = projectPath(name);
    const stat = lstatSync(source, { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.mtimeMs > cutoff)
        return false;
    const contents = readFileSync(source);
    // RFC 1952 preserves the bytes used to calculate evidence digests.
    const compressed = gzipSync(contents);
    if (compressed.length >= contents.length)
        return false;
    const destination = projectPath(`${name}.gz`);
    const directory = mkdtempSync(join(dirname(source), ".archive-"));
    const prepared = join(directory, "record.json.gz");
    const claimed = join(directory, "original.json");
    try {
        writeFileSync(prepared, compressed, { flag: "wx", mode: 0o600 });
        utimesSync(prepared, stat.atime, stat.mtime);
        try {
            linkSync(prepared, destination);
        }
        catch (error) {
            if (error.code !== "EEXIST")
                throw error;
        }
        requireCondition(isFile(destination) && gunzipSync(readFileSync(destination)).equals(contents), `归档与原文件不一致：${name}`);
        requireCondition(readObject(projectPath(CONFIG), CONFIG).feature === active, "当前任务已切换，停止归档");
        renameSync(source, claimed);
        if (!readFileSync(claimed).equals(contents)) {
            try {
                linkSync(claimed, source);
            }
            catch (error) {
                if (error.code !== "EEXIST")
                    throw error;
            }
            throw new Error(`原文件在归档期间变化。保留待恢复文件 ${relativeProject(claimed)}`);
        }
        rmSync(claimed);
        return true;
    }
    finally {
        rmSync(prepared, { force: true });
        if (!existsSync(claimed))
            rmdirSync(directory);
    }
}
function archiveEvidence() {
    const task = projectPath(CONFIG);
    if (!existsSync(task))
        return 0;
    const { feature } = readObject(task, CONFIG);
    requireCondition(typeof feature === "string" && FEATURE_PATTERN.test(feature), "功能编号无效");
    const settings = projectPath(".fxcode/archive.json");
    const afterDays = existsSync(settings) ? readObject(settings, "归档配置").afterDays : 60;
    requireCondition(typeof afterDays === "number" && Number.isSafeInteger(afterDays) && afterDays > 0, "归档配置 afterDays 必须是正整数");
    const cutoff = Date.now() - afterDays * 86_400_000;
    const delivered = projectPath(".fxcode/evidence/p8");
    if (!existsSync(delivered))
        return 0;
    let archived = 0;
    for (const entry of readdirSync(delivered, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name === feature || !FEATURE_PATTERN.test(entry.name))
            continue;
        const marker = projectPath(`.fxcode/evidence/p8/${entry.name}/stage.json`);
        const completion = isFile(marker) ? marker : projectPath(`.fxcode/evidence/p8/${entry.name}/stage.json.gz`);
        const stat = lstatSync(completion, { throwIfNoEntry: false });
        if (!stat?.isFile() || stat.mtimeMs > cutoff)
            continue;
        const record = completion === marker ? readObject(marker, "P8 放行证据")
            : object(JSON.parse(gunzipSync(readFileSync(completion)).toString("utf8")), "无法读取已归档的 P8 放行证据");
        // Ten-stage installs stored integration-test results under p8; those carry test cases and mean "not delivered".
        if (record.verdict !== "pass" || Object.hasOwn(record, "cases"))
            continue;
        for (const stage of [...STAGES, "unit"]) {
            const folder = `.fxcode/evidence/${stage}/${entry.name}`;
            const directory = projectPath(folder);
            if (!existsSync(directory))
                continue;
            for (const file of readdirSync(directory, { withFileTypes: true })) {
                if (!file.isFile())
                    continue;
                if (file.name !== "stage.json" && !(stage === "p6" && /^AC-[0-9]+-(red|green)\.json$/u.test(file.name)))
                    continue;
                if (archiveEvidenceFile(`${folder}/${file.name}`, cutoff, feature))
                    archived++;
            }
        }
    }
    return archived;
}
function observationPath(host, event) {
    return projectPath(`.fxcode/evidence/hooks/${host}/${event}.json`);
}
function observeHook(host, event, model) {
    try {
        store(observationPath(host, event), { host, event, model: model ?? "unknown" });
    }
    catch {
        console.error("无法记录本次 Hook 触发");
    }
}
function hookObservations() {
    const observed = {};
    for (const host of [...HOOK_HOSTS, "git"]) {
        for (const event of host === "git" ? ["pre-commit"] : HOOK_EVENTS) {
            const path = observationPath(host, event);
            if (!isFile(path))
                continue;
            const { time } = readObject(path, `${host} ${event} Hook 记录`);
            requireCondition(typeof time === "string"
                && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(time), "Hook 记录时间无效");
            (observed[host] ??= {})[event] = time;
        }
    }
    return observed;
}
function hook(event, hostName) {
    const payload = hookPayload(process.stdin.isTTY ? "" : readFileSync(0, "utf8"));
    const host = hookHost(hostName, payload);
    requireCondition(host, "未知 Hook 宿主");
    const model = typeof payload?.model === "string" ? payload.model
        : typeof payload?.model_id === "string" ? payload.model_id : undefined;
    if (payload)
        observeHook(host, event, model);
    let response;
    if (event === "start") {
        try {
            archiveEvidence();
        }
        catch (error) {
            console.error(`历史证据归档未完成：${errorMessage(error)}`);
        }
        response = hookAdvice(host, event, "从 .fxcode/START.md 开始。读取项目约定并判断用户意图。"
            + "需要改动时，按现有 SPEC 进入对应阶段。");
    }
    else if (isFile(projectPath(CONFIG))) {
        // stop 与 complete 共用同一条纪律：task.json 缺失或损坏时只警告放行，不约束会话。
        if (event === "stop") {
            try {
                response = hookAdvice(host, event, new Gate().status());
            }
            catch (error) {
                console.error(`无法生成阶段状态：${errorMessage(error)}`);
            }
        }
        else if (event === "complete") {
            try {
                new Gate().unitCheck();
            }
            catch (error) {
                response = hookBlock(host, `开发校验：${errorMessage(error)}`);
            }
        }
        else if (payload) {
            try {
                const edit = hookEdit(host, payload);
                // Bash 等非编辑工具也走此处拦截（窗格结构改动）；
                // 不提前 return，响应统一在函数末尾打印。
                if (!edit) {
                    if (event === "before") {
                        const paneDenial = hookShell(host, payload);
                        if (paneDenial)
                            response = hookDenial(host, paneDenial);
                    }
                }
                else {
                    const changed = editedPaths(edit);
                    const gate = new Gate();
                    if (event === "before")
                        gate.beforePatch(changed);
                    else {
                        const message = gate.afterPatch(changed);
                        if (message)
                            response = hookAdvice(host, event, message);
                    }
                }
            }
            catch (error) {
                // 补丁解析失败不阻断：宿主字段或补丁格式变化时不能杀掉所有编辑。
                if (error instanceof UnparsedPatch) {
                    console.error(`补丁解析未完成：${error.message}。已放行，请人工核对改动范围。`);
                    if (event === "after")
                        response = hookAdvice(host, "after", `补丁解析未完成：${error.message}。请人工核对改动范围。`);
                }
                else if (event === "before")
                    response = hookDenial(host, `开发校验：${errorMessage(error)}`);
                else
                    response = hookAdvice(host, event, "未能检查本次编辑范围。请运行阶段校验。");
            }
        }
    }
    if (response)
        console.log(JSON.stringify(response));
}
async function main(args) {
    const [command, target, by, actor] = args;
    if (command === "selfcheck" && args.length === 1) {
        for (const name of [GATE, HOOK_PROTOCOL, REPORTER, CONTRACT, ".fxcode/START.md", ".fxcode/task.example.json"]) {
            requireCondition(isFile(projectPath(name)), `缺少文件：${name}`);
        }
        readObject(projectPath(".fxcode/task.example.json"), ".fxcode/task.example.json");
        console.log("自检通过");
        return;
    }
    if (command === "hook" && hasMember(HOOK_EVENTS, target)
        && (args.length === 2 || (args.length === 4 && by === "--host"))) {
        hook(target, actor);
        return;
    }
    if (command === "hooks" && args.length === 1) {
        console.log(JSON.stringify({ observed: hookObservations() }));
        return;
    }
    if (command === "archive" && args.length === 1) {
        console.log(`历史证据归档：压缩 ${archiveEvidence()} 个文件`);
        return;
    }
    if (command === "git" && (args.length === 1 || (args.length === 2 && target === "--hook"))) {
        const staged = new Set(git("diff", "--cached", "--name-only", "--no-renames", "-z").toString("utf8")
            .split("\0").filter(Boolean));
        if (target === "--hook")
            observeHook("git", "pre-commit");
        if (staged.size > 0)
            new Gate().precommit(staged);
        return;
    }
    if (command === "status" && args.length === 1) {
        const summary = new Gate().status();
        console.log(summary);
        await report({ type: "status", payload: { command: "status", summary } });
        return;
    }
    if (command === "unit" && (args.length === 1 || (args.length === 2 && target === "--check"))) {
        const gate = new Gate();
        if (target === "--check")
            gate.unitCheck();
        else
            gate.unit();
        console.log(target === "--check" ? "unit --check：通过" : "unit：单元测试通过");
        return;
    }
    // 章节按需读取：成员会话只读身份文件与当前阶段章节，不读 81 KB 全文。
    // 给出行号区间，Agent 用一次 Read(offset,limit) 命中，省掉 grep 往返。
    // 切换阶段时由各成员重跑，输出始终对应当前功能。
    if (command === "reading" && (args.length === 1 || args.length === 2)) {
        const gate = new Gate();
        if (args.length === 2 && !STAGES.includes(target)) {
            throw new Error(`阶段无效：${target}。可用 p1 至 p8（含 p4a），或不带阶段取当前阶段`);
        }
        const current = STAGES.includes(target) ? target : (() => {
            for (const candidate of STAGES) {
                try {
                    gate.verify(candidate);
                }
                catch {
                    return candidate;
                }
            }
            return "p1";
        })();
        const chapter = { "p1": 5, "p2": 6, "p3": 7, "p4": 8, "p4a": 8, "p5": 9, "p6": 10, "p7": 11, "p8": 12 }[current];
        const lines = readFileSync(projectPath(CONTRACT), "utf8").split("\n");
        const endOf = (start) => {
            const index = lines.findIndex((line, at) => at > start && line.startsWith("## "));
            return index === -1 ? lines.length : index;
        };
        const range = (heading) => {
            const index = lines.findIndex((line) => line.startsWith(`## ${heading}`));
            requireCondition(index >= 0, `规范缺少章节：${heading}`);
            return `${index + 1}–${endOf(index)}`;
        };
        const sections = [`CONTRACT.md 第 ${chapter} 章＝第 ${range(String(chapter))} 行（本阶段规则）`,
            `第 13 章＝第 ${range("13.")} 行（校验入口）`,
            `dev-team.md 第 4.1 节（派工通道）、第 5 节（执行者自验）按节读`];
        console.log(`当前阶段 ${current}。必读：.fxcode/START.md、本次任务卡（卡内含角色与约束）。按行读：${sections.join("；")}。全文按需查，不整篇读。`);
        return;
    }
    if ((command === "check" || command === "verify") && args.length === 2 && hasMember(STAGES, target)) {
        const gate = new Gate();
        if (command === "verify") {
            gate.verify(target);
        }
        else {
            try {
                gate.check(target);
            }
            catch (error) {
                rmSync(gate.evidence(target), { force: true });
                throw error;
            }
        }
    }
    else if (command === "attest" && args.length === 4 && hasMember(STAGES, target)
        && isAttestationStage(target) && by === "--by" && actor) {
        new Gate().attest(target, actor);
    }
    else if ((command === "red" || command === "green") && args.length === 2 && CASE_PATTERN.test(target)) {
        new Gate().tdd(command, target);
    }
    else {
        requireCondition(args.length === 1 && (command === "--help" || command === "-h"), "命令无效。请运行 gate.mjs --help");
        console.log("gate.mjs <selfcheck | status | reading [阶段] | check p1…p4a、p6…p8 | verify p1…p8 | attest 阶段 --by 成员 | red AC | green AC | unit [--check] | archive | hooks | git>");
        return;
    }
    console.log(`${command} ${target}：通过`);
    const config = new Gate().config;
    const base = { command, feature: config.feature, acs: Object.keys(config.acceptance ?? {}), roles: config.roles };
    if (command === "red" || command === "green") {
        await report({ type: "step", payload: { ...base, ac: target, phase: "p6", verdict: command === "red" ? "fail" : "pass" } });
    }
    else if (command === "check" || command === "attest") {
        const payload = { ...base, phase: target, verdict: "pass" };
        if (command === "attest")
            payload.actor = actor;
        await report({ type: "step", payload, actor });
    }
}
main(process.argv.slice(2)).catch((error) => {
    console.error(`校验未通过：${errorMessage(error)}`);
    process.exitCode = 1;
});
