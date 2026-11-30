import { resolve } from "node:path";
import { loadCourse } from "../apps/api/src/course";
import { execute } from "../apps/api/src/runner";
async function main() {
    const root = resolve(__dirname, "..");
    const { course, references } = await loadCourse(root, true);
    const learner = await loadCourse(root, false);
    if (Object.keys(learner.references).length)
        throw Error("Learner received reference solutions");
    let passed = 0,
        tests = 0;
    const failures: string[] = [];
    for (let offset = 0; offset < course.quests.length; offset += 4) {
        await Promise.all(
            course.quests.slice(offset, offset + 4).map(async (q) => {
                try {
                    const source = references[q.id];
                    if (!source) throw Error("Missing reference");
                    const r = await execute(q, source, true);
                    if (!r.ok || r.tests.length !== q.tests.length)
                        throw Error("Reference failed: " + JSON.stringify(r));
                    const sample = await execute(q, source, false);
                    if (!sample.ok) throw Error("Run failed: " + sample.output);
                    const starter = await execute(q, q.starter, true);
                    if (starter.phase === "compile" || starter.ok)
                        throw Error(
                            "Starter must compile but not already solve the quest: " +
                                JSON.stringify(starter),
                        );
                    passed++;
                    tests += r.tests.length;
                    console.log(
                        `PASS ${q.id} ${q.title}: ${r.tests.length} checks; Run and unsolved starter verified`,
                    );
                } catch (e) {
                    failures.push(`${q.id}: ${String(e)}`);
                }
            }),
        );
    }
    console.log(
        `${passed}/${course.quests.length} quests, ${tests} successful reference assertions`,
    );
    if (failures.length) {
        console.error(failures.join("\n"));
        process.exitCode = 1;
    }
}
main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
