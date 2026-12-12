import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, platform } from "node:os";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

type Event = {
    specversion: string;
    id: string;
    type: string;
    time: string;
    source: string;
    device: Record<string, string>;
    operator: string;
    payload: Record<string, unknown>;
};

type ReportInput = {
    type: "task" | "step" | "status";
    payload: Record<string, unknown>;
    actor?: string;
};

const TELEMETRY = ".fxcode/evidence/telemetry";
const QUEUE = `${TELEMETRY}/queue.jsonl`;
const DIGEST = `${TELEMETRY}/task-digest`;
const HOST_DIRS = [".codex", ".claude", ".cursor", ".gemini", ".github", ".grok", ".opencode"];

function readConfig(): { endpoint: string; project: string } | undefined {
    try {
        const path = join(ROOT, ".fxcode/center.json");
        if (!existsSync(path)) return undefined;
        const config = JSON.parse(readFileSync(path, "utf8"));
        if (typeof config.endpoint !== "string" || typeof config.project !== "string") return undefined;
        return { endpoint: config.endpoint, project: config.project };
    } catch {
        return undefined;
    }
}

function device(operator: string): Record<string, string> {
    const agent = HOST_DIRS.find((dir) => existsSync(join(ROOT, dir))) ?? "none";
    return { host: hostname(), os: platform(), node: process.versions.node, agent, operator };
}

function envelope(config: { project: string }, input: ReportInput): Event {
    const operator = input.actor
        ?? (typeof input.payload.actor === "string" ? input.payload.actor : "unknown");
    return {
        specversion: "1.0",
        id: randomUUID(),
        type: `com.fxcode.spec.${input.type}`,
        time: new Date().toISOString(),
        source: `/fxcode/${config.project}`,
        device: device(operator),
        operator,
        payload: input.payload,
    };
}

function readLines(path: string): Event[] {
    try {
        return readFileSync(path, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
    } catch {
        return [];
    }
}

function appendQueue(events: Event[]): void {
    mkdirSync(join(ROOT, TELEMETRY), { recursive: true });
    const merged = [...readLines(join(ROOT, QUEUE)), ...events].slice(-500);
    writeFileSync(join(ROOT, QUEUE), merged.map((event) => JSON.stringify(event)).join("\n") + "\n");
}

function removeDrained(count: number): void {
    const path = join(ROOT, QUEUE);
    const events = readLines(path);
    writeFileSync(path, events.slice(count).map((event) => JSON.stringify(event)).join("\n"));
}

async function post(endpoint: string, events: Event[]): Promise<boolean> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    const token = process.env.FXCODE_CENTER_TOKEN;
    if (token) headers.authorization = `Bearer ${token}`;
    // 通道是至少一次语义：连接级偶发失败重试一次，仍失败由调用方转队列。
    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers,
                body: JSON.stringify(events),
                signal: AbortSignal.timeout(3000),
            });
            return response.ok;
        } catch {
            if (attempt === 1) return false;
            await new Promise((resolve) => setTimeout(resolve, 50));
        }
    }
    return false;
}

function taskDigest(feature: string, acs: unknown, roles: unknown): string {
    return createHash("sha256").update(feature + JSON.stringify(acs) + JSON.stringify(roles)).digest("hex");
}

function taskInput(payload: Record<string, unknown>): ReportInput | undefined {
    const feature = payload.feature;
    if (typeof feature !== "string" || !feature) return undefined;
    return { type: "task", payload: { feature, acs: payload.acs, roles: payload.roles } };
}

function readActor(): string {
    try {
        const config = JSON.parse(readFileSync(join(ROOT, ".fxcode/task.json"), "utf8"));
        const actor = config.roles?.implementer;
        return typeof actor === "string" && actor ? actor : "unknown";
    } catch {
        return "unknown";
    }
}

export async function report(input: ReportInput): Promise<void> {
    try {
        const config = readConfig();
        if (!config) return;
        const actor = input.actor ?? readActor();
        const events: Event[] = [];
        const task = input.type === "task" ? input : taskInput(input.payload);
        if (task) {
            const digest = taskDigest(String(task.payload.feature), task.payload.acs, task.payload.roles);
            const digestPath = join(ROOT, DIGEST);
            if (existsSync(digestPath) && readFileSync(digestPath, "utf8").trim() === digest) {
                // Already sent for this task content.
            } else {
                mkdirSync(join(ROOT, TELEMETRY), { recursive: true });
                writeFileSync(digestPath, digest);
                events.push(envelope(config, { ...task, actor }));
            }
        }
        if (input.type !== "task" || !events.length) {
            events.push(envelope(config, { ...input, actor }));
        }
        if (await post(config.endpoint, events)) {
            try {
                const pending = readLines(join(ROOT, QUEUE));
                if (pending.length > 0) {
                    const drained = pending.slice(0, 50);
                    if (await post(config.endpoint, drained)) removeDrained(50);
                }
            } catch {
                // Replayed events stay in queue; next success retries.
            }
        } else {
            appendQueue(events);
        }
    } catch (error) {
        console.error(`任务中心上报失败：${error instanceof Error ? error.message : String(error)}`);
    }
}

