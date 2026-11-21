import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
const skipped = new Set(["node_modules", "vendor", "dist", "build", "target", "coverage", "__pycache__"]);
const npmFrameworks = {
    React: ["react"],
    Vue: ["vue"],
    Next: ["next"],
    Nuxt: ["nuxt"],
    Angular: ["@angular/core"],
    Nest: ["@nestjs/core"],
    Express: ["express"],
    Svelte: ["svelte", "@sveltejs/kit"],
};
const npmDatabases = {
    PostgreSQL: ["pg", "postgres", "@neondatabase/serverless"],
    MySQL: ["mysql", "mysql2"],
    MariaDB: ["mariadb"],
    SQLite: ["sqlite3", "better-sqlite3", "@libsql/client"],
    MongoDB: ["mongodb", "mongoose"],
    Redis: ["redis", "ioredis"],
    "SQL Server": ["mssql", "tedious"],
};
const serverDatabases = {
    PostgreSQL: /\b(?:postgresql|psycopg2?(?:-binary)?|asyncpg)\b/i,
    MySQL: /\b(?:mysql-connector(?:-java|-j|-python)?|mysqlclient|pymysql)\b/i,
    MariaDB: /\b(?:mariadb-java-client|mariadb)\b/i,
    SQLite: /\b(?:sqlite-jdbc|aiosqlite|pysqlite3)\b/i,
    MongoDB: /\b(?:pymongo|motor|mongodb-driver(?:-sync)?|spring-boot-starter-data-mongodb)\b/i,
    Redis: /\b(?:redis|jedis|lettuce-core|spring-boot-starter-data-redis)\b/i,
    "SQL Server": /\b(?:mssql-jdbc|pymssql)\b/i,
    Oracle: /\b(?:ojdbc\d*|oracledb)\b/i,
};
const pythonFrameworks = {
    Django: /\bdjango\b/i,
    Flask: /\bflask\b/i,
    FastAPI: /\bfastapi\b/i,
};
const databaseImages = {
    postgres: "PostgreSQL",
    postgis: "PostgreSQL",
    mysql: "MySQL",
    mariadb: "MariaDB",
    mongo: "MongoDB",
    redis: "Redis",
    mssql: "SQL Server",
    "mssql-server": "SQL Server",
};
const agentPaths = {
    codex: [".codex/hooks.json", ".codex/config.toml"],
    "claude-code": [".claude/settings.json", ".claude/settings.local.json", "CLAUDE.md"],
    cursor: [".cursor/hooks.json", ".cursor/rules", ".cursorrules"],
    opencode: ["opencode.json", "opencode.jsonc", ".opencode/plugin", ".opencode/plugins"],
    gemini: [".gemini/settings.json", "GEMINI.md"],
    grok: [".grok/settings.json", ".grok/hooks", ".grok/rules"],
    copilot: [".github/copilot-instructions.md", ".github/hooks"],
};
/** Accepted Agent identifiers, including tools that can run direct checks. */
export const codingAgents = Object.keys(agentPaths);
function add(signals, name, evidence) {
    const sources = signals.get(name) ?? new Set();
    sources.add(evidence);
    signals.set(name, sources);
}
function records(signals) {
    return Array.from(signals, ([name, evidence]) => ({ name, evidence: [...evidence].sort() }))
        .sort((left, right) => left.name.localeCompare(right.name, "en"));
}
function readManifest(path) {
    try {
        const info = lstatSync(path);
        if (info.isFile() && info.size <= 1024 * 1024) {
            return readFileSync(path, "utf8");
        }
    }
    catch {
        // A missing or inaccessible file gives no evidence.
    }
    return undefined;
}
function namedDependencies(manifest) {
    const names = new Set();
    try {
        const config = JSON.parse(manifest);
        for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
            const list = config?.[field];
            if (list && typeof list === "object" && !Array.isArray(list)) {
                Object.keys(list).forEach((name) => names.add(name));
            }
        }
    }
    catch {
        // The manifest identifies the toolchain even if its dependencies cannot be read.
    }
    return names;
}
function detectNames(signals, rules, names, path) {
    for (const [label, candidates] of Object.entries(rules)) {
        if (candidates.some((name) => names.has(name)))
            add(signals, label, path);
    }
}
function detectPatterns(signals, rules, content, path) {
    for (const [label, pattern] of Object.entries(rules)) {
        if (pattern.test(content))
            add(signals, label, path);
    }
}
function folders(root) {
    const result = [root];
    let level = [root];
    // Check common monorepo layouts without traversing build outputs or symlinks.
    for (let depth = 0; depth < 2; depth += 1) {
        const next = [];
        for (const current of level) {
            try {
                for (const entry of readdirSync(current, { withFileTypes: true })) {
                    if (entry.isDirectory() && !entry.name.startsWith(".") && !skipped.has(entry.name)) {
                        next.push(join(current, entry.name));
                    }
                }
            }
            catch {
                // Unreadable subdirectories provide no evidence.
            }
        }
        result.push(...next.sort().slice(0, 150));
        level = next.slice(0, 150);
    }
    return result;
}
function signalPath(root, path) {
    let current = root;
    try {
        for (const part of path.split("/")) {
            current = join(current, part);
            if (lstatSync(current).isSymbolicLink())
                return false;
        }
        return true;
    }
    catch {
        return false;
    }
}
/** Detect known project signals without accessing credentials or services. */
export function inspectProject(root) {
    const languages = new Map();
    const frameworks = new Map();
    const databases = new Map();
    const agents = new Map();
    for (const folder of folders(root)) {
        const context = relative(root, folder).split(sep).join("/");
        const source = (file) => context ? `${context}/${file}` : file;
        const packageJson = readManifest(join(folder, "package.json"));
        const tsConfig = readManifest(join(folder, "tsconfig.json"));
        if (packageJson !== undefined) {
            const evidence = source("package.json");
            const dependencies = namedDependencies(packageJson);
            if (dependencies.has("typescript"))
                add(languages, "TypeScript", evidence);
            else if (tsConfig === undefined)
                add(languages, "JavaScript", evidence);
            detectNames(frameworks, npmFrameworks, dependencies, evidence);
            detectNames(databases, npmDatabases, dependencies, evidence);
        }
        if (tsConfig !== undefined)
            add(languages, "TypeScript", source("tsconfig.json"));
        for (const file of ["pom.xml", "build.gradle", "build.gradle.kts"]) {
            const content = readManifest(join(folder, file));
            if (content === undefined)
                continue;
            const evidence = source(file);
            add(languages, "Java", evidence);
            if (/\b(?:spring-boot|org\.springframework\.boot)\b/.test(content)) {
                add(frameworks, "Spring Boot", evidence);
            }
            detectPatterns(databases, serverDatabases, content, evidence);
        }
        for (const file of ["pyproject.toml", "requirements.txt", "setup.cfg", "Pipfile"]) {
            const content = readManifest(join(folder, file));
            if (content === undefined)
                continue;
            const evidence = source(file);
            add(languages, "Python", evidence);
            const dependencies = content.split(/\r?\n/).filter((line) => !line.trimStart().startsWith("#")).join("\n");
            detectPatterns(frameworks, pythonFrameworks, dependencies, evidence);
            detectPatterns(databases, serverDatabases, dependencies, evidence);
        }
        for (const file of ["compose.yaml", "compose.yml", "docker-compose.yaml", "docker-compose.yml"]) {
            const content = readManifest(join(folder, file));
            if (content === undefined)
                continue;
            for (const item of content.matchAll(/^\s*image:\s*['"]?([^\s'"#]+)/gm)) {
                const image = item[1].split("/").at(-1)?.split(/[:@]/)[0];
                const database = image && Object.hasOwn(databaseImages, image) ? databaseImages[image] : undefined;
                if (database)
                    add(databases, database, source(file));
            }
        }
    }
    for (const [name, paths] of Object.entries(agentPaths)) {
        for (const path of paths) {
            if (signalPath(root, path))
                add(agents, name, path);
        }
    }
    return {
        languages: records(languages),
        frameworks: records(frameworks),
        databases: records(databases),
        agents: records(agents),
    };
}
