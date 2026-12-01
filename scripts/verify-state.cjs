const fs = require("node:fs"),
    path = require("node:path"),
    os = require("node:os"),
    assert = require("node:assert/strict"),
    Module = require("node:module");
const ts = require(process.env.TS_ROOT || "typescript");
const source = process.cwd();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "runeforge-state-"));
const dist = path.join(temp, "apps/api/dist");
fs.mkdirSync(dist, { recursive: true });
fs.cpSync(path.join(source, "courses"), path.join(temp, "courses"), {
    recursive: true,
});
for (const name of [
    "main",
    "runner",
    "java-ls",
    "course",
    "mentor",
    "mentor-policy",
])
    fs.writeFileSync(
        path.join(dist, name + ".js"),
        ts.transpileModule(
            fs.readFileSync(
                path.join(source, "apps/api/src", name + ".ts"),
                "utf8",
            ),
            {
                compilerOptions: {
                    target: ts.ScriptTarget.ES2022,
                    module: ts.ModuleKind.CommonJS,
                    experimentalDecorators: true,
                    emitDecoratorMetadata: true,
                    esModuleInterop: true,
                },
            },
        ).outputText,
    );
const load = Module._load;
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
    return load.call(this, name, ...args);
};
async function boot(profile, db = false, importFile = false) {
    delete process.env.REALM_PROFILE;
    delete process.env.DATABASE_URL;
    delete process.env.REALM_IMPORT_FILE;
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
(async () => {
    try {
        fs.mkdirSync(path.join(temp, ".realm"));
        const original = {
            progress: {
                "01": {
                    code: "old code",
                    completed: true,
                    attempts: 2,
                    updatedAt: "2026-11-29",
                },
            },
        };
        fs.writeFileSync(
            path.join(temp, ".realm/progress.json"),
            JSON.stringify(original),
        );
        let learner = await boot("learner");
        assert.equal(learner.getProgress().profile, "learner");
        assert.deepEqual(learner.getProgress().progress, original.progress);
        assert.equal(learner.getCourse().quests.length, 49);
        await assert.rejects(
            () => learner.devAction({ action: "reset-all" }),
            /disabled/,
        );
        await learner.hint("01");
        await learner.hint("01");
        await learner.hint("01");
        assert.equal(learner.getProgress().progress["01"].hintsRevealed, 2);
        assert.equal(learner.getProgress().progress["01"].code, "old code");
        learner = await boot("learner");
        assert.equal(learner.getProgress().progress["01"].hintsRevealed, 2);
        const learnerBytes = fs.readFileSync(
            path.join(temp, ".realm/progress.json"),
            "utf8",
        );
        let dev = await boot("developer");
        assert.equal(dev.getProgress().profile, "developer");
        assert.deepEqual(dev.getProgress().progress, {});
        await dev.devAction({ action: "complete", id: "01" });
        assert.equal(dev.getProgress().progress["01"].completed, true);
        assert.ok(
            (await dev.devAction({ action: "reference", id: "01" })).code,
        );
        await dev.devAction({ action: "level-up" });
        assert.equal(
            Object.values(dev.getProgress().progress).filter((x) => x.completed)
                .length,
            3,
        );
        await dev.devAction({ action: "seed" });
        assert.equal(
            Object.values(dev.getProgress().progress).filter((x) => x.completed)
                .length,
            Math.floor(dev.getCourse().quests.length / 2),
        );
        await dev.hint("03");
        await dev.devAction({ action: "reset", id: "03" });
        assert.ok(!dev.getProgress().progress["03"]);
        dev = await boot("developer");
        assert.ok(!dev.getProgress().progress["03"]);
        await dev.devAction({ action: "reset-all" });
        assert.deepEqual(dev.getProgress().progress, {});
        assert.equal(
            fs.readFileSync(path.join(temp, ".realm/progress.json"), "utf8"),
            learnerBytes,
        );
        console.log(
            "PASS local learner compatibility, hint cap/persistence, dev guards, completion, reference, level-up, seed, individual reset, full reset, restart isolation",
        );
        let dbLearner = await boot("learner", true, true);
        assert.equal(dbLearner.getProgress().progress["01"].hintsRevealed, 2);
        assert.equal(dbLearner.getProgress().storage, "PostgreSQL");
        await dbLearner.save("01", { code: "database code" });
        dbLearner = await boot("learner", true, true);
        assert.equal(
            dbLearner.getProgress().progress["01"].code,
            "database code",
        );
        let dbDev = await boot("developer", true);
        assert.deepEqual(dbDev.getProgress().progress, {});
        await dbDev.devAction({ action: "seed" });
        await dbDev.devAction({ action: "reset-all" });
        assert.equal(rows.get(1).progress["01"].code, "database code");
        assert.deepEqual(rows.get(2).progress, {});
        console.log(
            "PASS mocked PostgreSQL migration (no overwrite) and profile row separation",
        );
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
        Module._load = load;
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
