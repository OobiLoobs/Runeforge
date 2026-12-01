/* Integration-style controller test with real filesystem and mocked Nest, PostgreSQL, Ollama. */
const fs = require("node:fs"),
    path = require("node:path"),
    os = require("node:os"),
    assert = require("node:assert/strict"),
    Module = require("node:module");
const ts = require(process.env.TS_ROOT || "typescript");
const root = process.cwd(),
    temp = fs.mkdtempSync(path.join(os.tmpdir(), "runeforge-mentor-")),
    dist = path.join(temp, "apps/api/dist");
fs.mkdirSync(dist, { recursive: true });
fs.cpSync(path.join(root, "courses"), path.join(temp, "courses"), {
    recursive: true,
});
for (const name of [
    "main",
    "runner",
    "java-ls",
    "course",
    "mentor",
    "mentor-policy",
]) {
    const code = fs.readFileSync(
        path.join(root, "apps/api/src", name + ".ts"),
        "utf8",
    );
    const result = ts.transpileModule(code, {
        reportDiagnostics: true,
        compilerOptions: {
            target: ts.ScriptTarget.ES2022,
            module: ts.ModuleKind.CommonJS,
            experimentalDecorators: true,
            emitDecoratorMetadata: true,
            esModuleInterop: true,
        },
    });
    assert.equal((result.diagnostics ?? []).length, 0, name);
    fs.writeFileSync(path.join(dist, name + ".js"), result.outputText);
}
const originalLoad = Module._load,
    originalFetch = global.fetch,
    originalEnv = { ...process.env };
let controllers = [],
    ready;
const rows = new Map();
class FakePool {
    async query(sql, params = []) {
        if (sql.startsWith("CREATE")) return { rows: [] };
        if (sql.startsWith("SELECT"))
            return {
                rows: rows.has(params[0])
                    ? [{ data: structuredClone(rows.get(params[0])) }]
                    : [],
            };
        if (sql.includes("DO NOTHING")) {
            if (rows.has(params[0])) return { rowCount: 0, rows: [] };
            rows.set(params[0], JSON.parse(params[1]));
            return { rowCount: 1, rows: [{ id: params[0] }] };
        }
        if (sql.includes("DO UPDATE")) {
            rows.set(params[0], JSON.parse(params[1]));
            return { rowCount: 1, rows: [] };
        }
        throw Error(sql);
    }
    async end() {}
}
const noop = () => () => {};
Module._load = function (name, ...args) {
    if (name === "reflect-metadata") return {};
    if (name === "pg") return { Pool: FakePool };
    if (name === "@nestjs/common")
        return {
            Body: noop,
            Controller: noop,
            Get: noop,
            Post: noop,
            Param: noop,
            BadRequestException: class extends Error {},
            Module: (opts) => () => {
                controllers = opts.controllers;
            },
        };
    if (name === "@nestjs/core")
        return {
            NestFactory: {
                create: async () => ({
                    enableShutdownHooks() {},
                    listen: async () => ready(new controllers[0]()),
                }),
            },
        };
    return originalLoad.call(this, name, ...args);
};
async function boot(profile = "learner", db = false, importFile = false) {
    delete process.env.REALM_PROFILE;
    delete process.env.DATABASE_URL;
    delete process.env.REALM_IMPORT_FILE;
    process.env.REALM_MODEL = "test-model";
    delete process.env.REALM_MENTOR_REVIEW;
    if (profile === "developer") process.env.REALM_PROFILE = "developer";
    if (db) process.env.DATABASE_URL = "mock";
    if (importFile) process.env.REALM_IMPORT_FILE = "1";
    delete require.cache[path.join(dist, "main.js")];
    return await new Promise((resolve, reject) => {
        ready = resolve;
        require(path.join(dist, "main.js"));
        setTimeout(() => reject(Error("startup timeout")), 3000).unref();
    });
}
const requests = [];
let candidate =
        "Trace the current map for two identical entries. What happens the second time?",
    safe = true,
    fail = false,
    reviewFail = false,
    hold = null;
global.fetch = async (url, options) => {
    assert.equal(url, "http://127.0.0.1:11434/api/chat");
    const body = JSON.parse(options.body);
    requests.push(body);
    if (fail || (reviewFail && body.format)) return { ok: false, status: 503 };
    if (hold && !body.format) await hold.promise;
    return {
        ok: true,
        json: async () => ({
            message: {
                content: body.format ? JSON.stringify({ safe }) : candidate,
            },
            done_reason: "stop",
        }),
    };
};
const body = (mode = "hint", question = "", code = "first version") => ({
    mode,
    question,
    code,
    results: "test result for current source",
});
const mentorModule = require(path.join(dist, "mentor.js"));
(async () => {
    try {
        fs.mkdirSync(path.join(temp, ".realm"));
        const old = {
            progress: {
                "01": {
                    code: "existing learner code",
                    completed: true,
                    attempts: 2,
                    updatedAt: "2026-11-29",
                },
            },
        };
        fs.writeFileSync(
            path.join(temp, ".realm/progress.json"),
            JSON.stringify(old),
        );
        let learner = await boot();
        assert.deepEqual(learner.getProgress().progress, old.progress);
        assert.deepEqual(learner.mentorHistory("01"), {
            messages: [],
            archivedCount: 0,
        });
        await assert.rejects(
            () => learner.mentor("01", body("solution")),
            /confirmation/,
        );
        await assert.rejects(
            () => learner.mentor("01", body("question")),
            /question/,
        );
        await assert.rejects(
            () => learner.mentor("01", body("hint", "", "x".repeat(12001))),
            /too long/,
        );
        await assert.rejects(
            () => learner.mentor("missing", body()),
            /Unknown quest/,
        );
        let r = await learner.mentor("01", body());
        assert.equal(r.messages.length, 2);
        assert.equal(r.messages[1].content, candidate);
        assert.equal(requests.length, 2);
        assert.equal(requests[0].messages[0].role, "system");
        assert.equal(requests[1].format.properties.safe.type, "boolean");
        assert.equal(learner.getProgress().mentorThreads, undefined);
        assert.deepEqual(learner.getProgress().progress, old.progress);
        assert.equal(learner.mentorHistory("02").messages.length, 0);
        learner = await boot();
        assert.equal(learner.mentorHistory("01").messages.length, 2);
        r = await learner.mentor(
            "01",
            body(
                "question",
                "Why does put replace the mapping?",
                "second version",
            ),
        );
        assert.equal(r.messages.length, 4);
        const follow = requests.at(-2);
        assert.equal(follow.messages[1].role, "user");
        assert.equal(follow.messages[2].role, "assistant");
        const ctx = JSON.parse(follow.messages.at(-1).content);
        assert.equal(ctx.question, "Why does put replace the mapping?");
        assert.equal(ctx.context.codeChangedSinceLastChat, true);
        assert.equal(
            ctx.context.changedRegionSinceLastChat.previous,
            "first version",
        );
        assert.equal(
            ctx.context.changedRegionSinceLastChat.current,
            "second version",
        );
        assert.equal(ctx.context.results, "test result for current source");
        safe = false;
        r = await learner.mentor("01", body());
        assert.equal(r.messages.at(-1).guarded, true);
        assert.notEqual(r.messages.at(-1).content, candidate);
        safe = true;
        candidate = "```java\nreturn 1;\n```";
        const before = requests.length;
        r = await learner.mentor("01", body());
        assert.equal(r.messages.at(-1).guarded, true);
        assert.equal(requests.length, before + 1);
        r = await learner.mentor("01", {
            ...body("solution"),
            confirmSolution: true,
        });
        assert.equal(r.messages.at(-1).content, candidate);
        assert.equal(r.messages.at(-1).mode, "solution");
        candidate = "Trace the current values.";
        reviewFail = true;
        r = await learner.mentor("01", body());
        assert.equal(r.messages.at(-1).guarded, true);
        reviewFail = false;
        const count = learner.mentorHistory("01").messages.length;
        fail = true;
        await assert.rejects(
            () => learner.mentor("01", body()),
            /complete reply/,
        );
        assert.equal(learner.mentorHistory("01").messages.length, count);
        fail = false;
        let release;
        hold = { promise: new Promise((resolve) => (release = resolve)) };
        const pending = learner.mentor("01", body());
        await assert.rejects(() => learner.mentor("02", body()), /running/);
        await assert.rejects(() => learner.clearMentor("01"), /in progress/);
        release();
        hold = null;
        await pending;
        const bytes = fs.readFileSync(
            path.join(temp, ".realm/progress.json"),
            "utf8",
        );
        let dev = await boot("developer");
        assert.equal(dev.mentorHistory("01").messages.length, 0);
        await dev.mentor("01", body());
        await dev.devAction({ action: "reset", id: "01" });
        assert.equal(dev.mentorHistory("01").messages.length, 0);
        assert.equal(
            fs.readFileSync(path.join(temp, ".realm/progress.json"), "utf8"),
            bytes,
        );
        let dbLearner = await boot("learner", true, true);
        assert.equal(
            dbLearner.mentorHistory("01").messages.length,
            learner.mentorHistory("01").messages.length,
        );
        await dbLearner.mentor("02", body());
        dbLearner = await boot("learner", true);
        assert.equal(dbLearner.mentorHistory("02").messages.length, 2);
        let dbDev = await boot("developer", true);
        assert.equal(dbDev.mentorHistory("02").messages.length, 0);
        await dbDev.mentor("02", body());
        await dbDev.devAction({ action: "reset-all" });
        assert.equal(dbDev.mentorHistory("02").messages.length, 0);
        assert.equal(rows.get(1).mentorThreads["02"].messages.length, 2);
        await dbLearner.clearMentor("01");
        assert.equal(dbLearner.mentorHistory("01").messages.length, 0);
        assert.equal(dbLearner.mentorHistory("02").messages.length, 2);
        assert.deepEqual(dbLearner.getProgress().progress, old.progress);
        dbLearner = await boot("learner", true);
        assert.equal(dbLearner.mentorHistory("01").messages.length, 0);
        await learner.clearMentor("01");
        learner = await boot();
        assert.equal(learner.mentorHistory("01").messages.length, 0);
        assert.deepEqual(learner.getProgress().progress, old.progress);
        let t = mentorModule.emptyThread();
        for (let i = 0; i < 65; i++) {
            const msg = {
                id: String(i),
                role: "user",
                content: "question " + i,
                mode: "hint",
                createdAt: "now",
            };
            t = mentorModule.appendTurn(
                t,
                msg,
                { ...msg, role: "assistant" },
                { code: "x", attempts: i },
            );
        }
        assert.equal(t.messages.length, 120);
        assert.equal(t.archivedCount, 10);
        assert.equal(mentorModule.recentHistory(t).length, 12);
        assert.equal(mentorModule.recentHistory(t)[0].role, "user");
        console.log(
            "PASS: old-state compatibility, per-quest history, restart, follow-up context, review rejection, fence guard, explicit reveal, failure atomicity, concurrent request protection, learner/developer isolation, mocked PostgreSQL import/restart/clear, history bounds.",
        );
    } finally {
        global.fetch = originalFetch;
        Module._load = originalLoad;
        for (const k of [
            "REALM_PROFILE",
            "DATABASE_URL",
            "REALM_IMPORT_FILE",
            "REALM_MODEL",
            "REALM_MENTOR_REVIEW",
        ]) {
            if (originalEnv[k] === undefined) delete process.env[k];
            else process.env[k] = originalEnv[k];
        }
        fs.rmSync(temp, { recursive: true, force: true });
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
