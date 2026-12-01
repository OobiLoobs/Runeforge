import { randomUUID } from "node:crypto";
import {
    MentorThread,
    MentorMessage,
    MentorMode,
    MentorContext,
    emptyThread,
    appendTurn,
    publicThread,
    generateMentor,
} from "./mentor";
const mentorPending = new Set<string>();
import "reflect-metadata";
import {
    Body,
    Controller,
    Get,
    Post,
    Param,
    Module,
    BadRequestException,
    OnModuleDestroy,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { execute, Quest } from "./runner";
import { JavaLanguageServer } from "./java-ls";
import { loadCourse } from "./course";

const root = resolve(__dirname, "../../..");
const javaLS = new JavaLanguageServer(
    process.env.JDTLS_HOME ?? resolve(root, ".tools/jdtls"),
);
type Progress = {
    code: string;
    completed: boolean;
    attempts: number;
    updatedAt: string;
    hintsRevealed?: number;
};
type State = {
    progress: Record<string, Progress>;
    mentorThreads?: Record<string, MentorThread>;
};
let course: {
    chapters: { id: number; title: string; description: string }[];
    quests: Quest[];
};
let state: State = { progress: {} };
let pool: Pool | undefined;
let queue = Promise.resolve();
let running = false;
const developer = process.env.REALM_PROFILE === "developer";
const stateId = developer ? 2 : 1;
const file = resolve(
    root,
    developer ? ".realm/developer-progress.json" : ".realm/progress.json",
);
const aiEnabled = !!process.env.REALM_MODEL;
let references: Record<string, string> = {};
async function persist() {
    if (pool) {
        await pool.query(
            "INSERT INTO realm_state(id,data) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data",
            [stateId, JSON.stringify(state)],
        );
    } else {
        await mkdir(resolve(root, ".realm"), { recursive: true });
        await writeFile(file + ".tmp", JSON.stringify(state, null, 2));
        await rename(file + ".tmp", file);
    }
}
function update(fn: () => void) {
    const next = queue.then(async () => {
        const before = structuredClone(state);
        try {
            fn();
            await persist();
        } catch (e) {
            state = before;
            throw e;
        }
    });
    queue = next.catch(() => {});
    return next;
}
function quest(id: string) {
    const q = course.quests.find((q) => q.id === id);
    if (!q) throw new BadRequestException("Unknown quest");
    return q;
}
function entry(id: string) {
    return (state.progress[id] ??= {
        code: quest(id).starter,
        completed: false,
        attempts: 0,
        updatedAt: new Date().toISOString(),
    });
}
function source(body: any) {
    if (typeof body?.code !== "string" || body.code.length > 50000)
        throw new BadRequestException("Invalid code");
    return body.code as string;
}
@Controller("api")
class RealmController implements OnModuleDestroy {
    async onModuleDestroy() {
        await javaLS.close();
        await pool?.end();
    }
    @Get("java/status") javaStatus() {
        return javaLS.status();
    }
    @Post("java/:kind") async javaQuery(
        @Param("kind") kind: string,
        @Body() body: any,
    ) {
        if (!["completion", "hover", "diagnostics"].includes(kind))
            throw new BadRequestException("Unknown Java operation");
        quest(body.questId);
        if (
            kind !== "diagnostics" &&
            (!Number.isInteger(body.position?.line) ||
                !Number.isInteger(body.position?.character) ||
                body.position.line < 0 ||
                body.position.character < 0)
        )
            throw new BadRequestException("Invalid position");
        return javaLS.query(kind, body.questId, source(body), body.position);
    }
    @Get("course") getCourse() {
        return {
            ...course,
            quests: course.quests.map(({ tests, run, ...q }) => q),
        };
    }
    @Get("progress") getProgress() {
        return {
            progress: state.progress,
            storage: pool ? "PostgreSQL" : "Local file",
            profile: developer ? "developer" : "learner",
            aiEnabled,
        };
    }
    @Post("quests/:id/save") async save(
        @Param("id") id: string,
        @Body() body: any,
    ) {
        quest(id);
        const code = source(body);
        await update(() => {
            Object.assign(entry(id), {
                code,
                updatedAt: new Date().toISOString(),
            });
        });
        return { ok: true };
    }
    @Post("quests/:id/execute") async run(
        @Param("id") id: string,
        @Body() body: any,
    ) {
        const q = quest(id),
            code = source(body),
            submit = body.submit === true;
        if (running)
            throw new BadRequestException("Another execution is running");
        running = true;
        try {
            const result = await execute(q, code, submit);
            await update(() => {
                const p = entry(id);
                p.code = code;
                p.updatedAt = new Date().toISOString();
                if (submit) {
                    p.attempts++;
                    if (result.ok) p.completed = true;
                }
            });
            return { ...result, progress: state.progress };
        } finally {
            running = false;
        }
    }
    @Post("quests/:id/hint") async hint(@Param("id") id: string) {
        const q = quest(id);
        await update(() => {
            const p = entry(id);
            p.hintsRevealed = Math.min(
                q.hints.length,
                (p.hintsRevealed ?? 0) + 1,
            );
        });
        return { progress: state.progress };
    }
    @Get("quests/:id/mentor") mentorHistory(@Param("id") id: string) {
        quest(id);
        return publicThread(state.mentorThreads?.[id] ?? emptyThread());
    }
    @Post("quests/:id/mentor/clear") async clearMentor(
        @Param("id") id: string,
    ) {
        quest(id);
        if (mentorPending.has(id))
            throw new BadRequestException("Mentor response in progress");
        mentorPending.add(id);
        try {
            await update(() => {
                if (state.mentorThreads) delete state.mentorThreads[id];
            });
            return publicThread(emptyThread());
        } finally {
            mentorPending.delete(id);
        }
    }
    @Post("quests/:id/mentor") async mentor(
        @Param("id") id: string,
        @Body() body: any,
    ) {
        const q = quest(id),
            code = source(body),
            model = process.env.REALM_MODEL;
        if (!model) throw new BadRequestException("Local AI is not configured");
        if (code.length > 12000)
            throw new BadRequestException(
                "Code is too long for the mentor context (12,000 characters)",
            );
        const mode: MentorMode = body.mode ?? "hint";
        if (!["hint", "question", "solution"].includes(mode))
            throw new BadRequestException("Invalid mentor mode");
        if (mode === "solution" && body.confirmSolution !== true)
            throw new BadRequestException(
                "Explicit solution confirmation required",
            );
        const question =
            typeof body.question === "string" ? body.question.trim() : "";
        if (question.length > 2000 || (mode === "question" && !question))
            throw new BadRequestException(
                "Enter a question of 1–2,000 characters",
            );
        if (mentorPending.size)
            throw new BadRequestException("Another mentor request is running");
        mentorPending.add(id);
        try {
            const thread = state.mentorThreads?.[id] ?? emptyThread();
            const context: MentorContext = {
                quest: q.title,
                concept: q.concept,
                task: q.task,
                lesson: q.lesson,
                sections: q.sections,
                code,
                hints: q.hints.slice(0, state.progress[id]?.hintsRevealed ?? 0),
                results:
                    typeof body.results === "string"
                        ? body.results
                        : "No matching current-code test snapshot supplied",
                attempts: state.progress[id]?.attempts ?? 0,
            };
            const prompt =
                question ||
                (mode === "solution"
                    ? "Explain a worked solution."
                    : "Give me a small hint about my current attempt.");
            let reply: { text: string; guarded: boolean };
            try {
                reply = await generateMentor(
                    model,
                    thread,
                    context,
                    mode,
                    prompt,
                    process.env.REALM_MENTOR_REVIEW !== "0",
                );
            } catch (e) {
                console.warn(
                    "Mentor generation failed:",
                    e instanceof Error ? e.message : String(e),
                );
                throw new BadRequestException(
                    "Local AI did not return a complete reply. Check Ollama and the configured model, then retry.",
                );
            }
            const timestamp = new Date().toISOString();
            const user: MentorMessage = {
                id: randomUUID(),
                role: "user",
                content: prompt,
                mode,
                createdAt: timestamp,
            };
            const assistant: MentorMessage = {
                id: randomUUID(),
                role: "assistant",
                content: reply.text,
                mode,
                createdAt: timestamp,
                guarded: reply.guarded,
            };
            await update(() => {
                (state.mentorThreads ??= {})[id] = appendTurn(
                    thread,
                    user,
                    assistant,
                    context,
                );
            });
            return {
                ...publicThread(state.mentorThreads![id]),
                text: reply.text,
                mode: "Local AI",
            };
        } finally {
            mentorPending.delete(id);
        }
    }

    @Post("developer/action") async devAction(@Body() body: any) {
        if (!developer)
            throw new BadRequestException(
                "Developer tools are disabled for learner profiles",
            );
        if (running || mentorPending.size)
            throw new BadRequestException("Execution in progress");
        const action = body?.action;
        const id = body?.id;
        const actions = [
            "complete",
            "reset",
            "reset-all",
            "seed",
            "level-up",
            "reference",
        ];
        if (!actions.includes(action))
            throw new BadRequestException("Unknown developer action");
        if (["complete", "reset", "reference"].includes(action)) quest(id);
        if (action === "reference") {
            if (!references[id])
                throw new BadRequestException(
                    "No reference solution for this quest",
                );
            return { progress: state.progress, code: references[id] };
        }
        await update(() => {
            if (action === "reset-all") state = { progress: {} };
            else if (action === "reset") {
                delete state.progress[id];
                if (state.mentorThreads) delete state.mentorThreads[id];
            } else if (action === "complete") {
                const p = entry(id);
                p.completed = true;
                p.attempts++;
            } else if (action === "seed") {
                state = { progress: {} };
                for (const q of course.quests.slice(
                    0,
                    Math.max(1, Math.floor(course.quests.length / 2)),
                )) {
                    const p = entry(q.id);
                    p.completed = true;
                    p.attempts = 1;
                    p.code = references[q.id] ?? q.starter;
                }
            } else if (action === "level-up") {
                const xp = () =>
                    course.quests
                        .filter((q) => state.progress[q.id]?.completed)
                        .reduce((sum, q) => sum + q.xp, 0);
                const target = (Math.floor(xp() / 250) + 1) * 250;
                if (course.quests.reduce((sum, q) => sum + q.xp, 0) < target)
                    return;
                for (const q of course.quests) {
                    if (xp() >= target) break;
                    if (!state.progress[q.id]?.completed) {
                        const p = entry(q.id);
                        p.completed = true;
                        p.attempts++;
                    }
                }
            }
        });
        return { progress: state.progress };
    }
}
@Module({ controllers: [RealmController] })
class AppModule {}
async function main() {
    ({ course, references } = await loadCourse(root, developer));
    if (process.env.DATABASE_URL) {
        pool = new Pool({ connectionString: process.env.DATABASE_URL });
        await pool.query(
            "CREATE TABLE IF NOT EXISTS realm_state(id integer PRIMARY KEY, data jsonb NOT NULL)",
        );
        const result = await pool.query(
            "SELECT data FROM realm_state WHERE id=$1",
            [stateId],
        );
        if (result.rows.length) state = result.rows[0].data;
        else if (process.env.REALM_IMPORT_FILE === "1") {
            try {
                const imported = JSON.parse(await readFile(file, "utf8"));
                if (
                    !imported.progress ||
                    typeof imported.progress !== "object" ||
                    Array.isArray(imported.progress)
                )
                    throw Error("Invalid progress file");
                const inserted = await pool.query(
                    "INSERT INTO realm_state(id,data) VALUES($1,$2) ON CONFLICT(id) DO NOTHING RETURNING id",
                    [stateId, JSON.stringify(imported)],
                );
                if (!inserted.rowCount)
                    throw Error(
                        "Profile already exists; refusing to overwrite",
                    );
                state = imported;
                console.log("Imported local profile into PostgreSQL");
            } catch (e: any) {
                if (e.code !== "ENOENT") throw e;
            }
        }
    } else {
        try {
            state = JSON.parse(await readFile(file, "utf8"));
        } catch (e: any) {
            if (e.code !== "ENOENT") throw e;
        }
    }
    const app = await NestFactory.create(AppModule);
    app.enableShutdownHooks();
    await app.listen(3000, "127.0.0.1");
}
main().catch((e) => {
    console.error(e);
    process.exit(1);
});
