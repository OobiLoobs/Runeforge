import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import type { Quest } from "./runner";
export interface Chapter {
    id: number;
    title: string;
    description: string;
}
export interface Course {
    chapters: Chapter[];
    quests: Quest[];
}
async function json(path: string) {
    return JSON.parse(await readFile(path, "utf8"));
}
export async function loadCourse(
    root: string,
    developer = false,
): Promise<{ course: Course; references: Record<string, string> }> {
    const base: Course = await json(join(root, "courses", "java.json"));
    const course: Course = { chapters: [], quests: [] };
    const references: Record<string, string> = Object.create(null);
    function add(pack: Course, label: string) {
        if (!Array.isArray(pack.chapters) || !Array.isArray(pack.quests))
            throw Error(`Invalid course pack ${label}`);
        for (const c of pack.chapters) {
            if (
                !Number.isInteger(c.id) ||
                c.id <= 0 ||
                !c.title ||
                !c.description ||
                course.chapters.some((x) => x.id === c.id)
            )
                throw Error(
                    `Invalid or duplicate chapter in ${label}: ${c.id}`,
                );
            course.chapters.push(c);
        }
        for (const q of pack.quests) {
            if (
                typeof q.id !== "string" ||
                !/^\d{2,}$/.test(q.id) ||
                course.quests.some((x) => x.id === q.id) ||
                !course.chapters.some((c) => c.id === q.chapter) ||
                !Number.isInteger(q.xp) ||
                q.xp <= 0 ||
                ![
                    "title",
                    "concept",
                    "story",
                    "lesson",
                    "task",
                    "starter",
                    "example",
                    "run",
                ].every(
                    (k) =>
                        typeof (q as any)[k] === "string" &&
                        (q as any)[k].trim(),
                ) ||
                !Array.isArray(q.tests) ||
                !q.tests.length ||
                q.tests.some(
                    (t) =>
                        !Array.isArray(t) ||
                        t.length !== 2 ||
                        t.some((v) => typeof v !== "string" || !v.trim()),
                ) ||
                new Set(q.tests.map((t) => t[0])).size !== q.tests.length ||
                !Array.isArray(q.hints) ||
                q.hints.some((h) => typeof h !== "string" || !h.trim()) ||
                (q.sections !== undefined &&
                    (!Array.isArray(q.sections) ||
                        q.sections.some((s) => !s.title || !s.text)))
            )
                throw Error(`Invalid or duplicate quest ${q.id} in ${label}`);
            course.quests.push(q);
        }
    }
    async function addReferences(path: string, quests: Quest[]) {
        if (!developer) return;
        try {
            const data = await json(path);
            for (const [id, code] of Object.entries(data)) {
                if (
                    !quests.some((q) => q.id === id) ||
                    typeof code !== "string" ||
                    !code.trim()
                )
                    throw Error(`Invalid reference ${id} in ${path}`);
                references[id] = code;
            }
        } catch (e: any) {
            if (e.code !== "ENOENT") throw e;
        }
    }
    add(base, "base");
    await addReferences(
        join(root, "courses", "java-reference.json"),
        base.quests,
    );
    const dir = join(root, "courses", "packs");
    let entries: import("node:fs").Dirent[] = [];
    try {
        entries = await readdir(dir, { withFileTypes: true });
    } catch (e: any) {
        if (e.code !== "ENOENT") throw e;
    }
    for (const entry of entries
        .filter((e) => e.isDirectory())
        .sort((a, b) => a.name.localeCompare(b.name))) {
        const folder = join(dir, entry.name),
            pack: Course = await json(join(folder, "course.json"));
        add(pack, entry.name);
        await addReferences(join(folder, "references.json"), pack.quests);
    }
    // Explicit chapter order, stable quest order within each chapter. Existing IDs and XP never change.
    course.chapters.sort((a, b) => a.id - b.id);
    course.quests.sort((a, b) => a.chapter - b.chapter);
    return { course, references };
}
