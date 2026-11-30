import { spawn } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
export interface Quest {
    id: string;
    chapter: number;
    title: string;
    concept: string;
    xp: number;
    story: string;
    lesson: string;
    task: string;
    starter: string;
    example: string;
    run: string;
    tests: [string, string][];
    hints: string[];
    sections?: {
        title: string;
        text: string;
        code?: string;
        question?: string;
    }[];
}
function command(
    exe: string,
    args: string[],
    cwd: string,
    ms: number,
): Promise<{ ok: boolean; output: string }> {
    return new Promise((resolve) => {
        let output = "",
            done = false;
        const p = spawn(exe, args, {
            cwd,
            stdio: ["ignore", "pipe", "pipe"],
            env: {
                PATH: process.env.PATH,
                JAVA_HOME: process.env.JAVA_HOME,
                LANG: "en_US.UTF-8",
            },
            detached: process.platform !== "win32",
        });
        const finish = (ok: boolean, extra = "") => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve({ ok, output: output + extra });
        };
        const kill = () => {
            try {
                if (process.platform !== "win32" && p.pid)
                    process.kill(-p.pid, "SIGKILL");
                else p.kill("SIGKILL");
            } catch {}
        };
        const timer = setTimeout(() => {
            kill();
            finish(false, "\nExecution timed out.");
        }, ms);
        const append = (b: Buffer) => {
            output += b.toString();
            if (output.length > 16000) {
                output = output.slice(0, 16000);
                kill();
                finish(false, "\nOutput limit reached.");
            }
        };
        p.stdout.on("data", append);
        p.stderr.on("data", append);
        p.on("error", (e) => finish(false, e.message));
        p.on("close", (code) => finish(code === 0));
    });
}
export async function execute(q: Quest, source: string, submit: boolean) {
    const dir = await mkdtemp(join(tmpdir(), "realm-"));
    try {
        const helper = `static boolean checkPurchase(int gold,int price,int expected,int before,int after){var m=new java.util.HashMap<String,Integer>();if(before>0)m.put("potion",before);return Main.purchaseItem(m,"potion",price,gold)==expected && m.equals(after==0?java.util.Map.of():java.util.Map.of("potion",after));}`;
        const checks = q.tests
            .map(
                ([name, expr], i) =>
                    `try { System.out.println("REALM_TEST_${i}:" + (${expr})); } catch(Throwable e){System.out.println("REALM_TEST_${i}:false");System.err.println(e);}`,
            )
            .join("\n");
        await writeFile(join(dir, "Main.java"), source);
        await writeFile(
            join(dir, "RealmHarness.java"),
            `public class RealmHarness { ${q.id === "04" ? helper : ""} public static void main(String[] args) { ${submit ? checks : q.run} } }`,
        );
        const c = await command(
            "javac",
            ["-J-Xmx256m", "Main.java", "RealmHarness.java"],
            dir,
            12000,
        );
        if (!c.ok)
            return { ok: false, phase: "compile", output: c.output, tests: [] };
        const r = await command(
            "java",
            ["-Xmx128m", "-cp", dir, "RealmHarness"],
            dir,
            4000,
        );
        const tests = submit
            ? q.tests.map(([name], i) => ({
                  name,
                  passed: r.output
                      .split(/\r?\n/)
                      .includes(`REALM_TEST_${i}:true`),
              }))
            : [];
        return {
            ok: r.ok && (!submit || tests.every((t) => t.passed)),
            phase: "run",
            output: r.output.replace(
                /^REALM_TEST_\d+:(true|false)\r?\n?/gm,
                "",
            ),
            tests,
        };
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}
