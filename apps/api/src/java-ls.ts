import { spawn, ChildProcessWithoutNullStreams } from "node:child_process";
import {
    mkdir,
    writeFile,
    readdir,
    access,
    mkdtemp,
    rm,
} from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
export class JavaLanguageServer {
    private process?: ChildProcessWithoutNullStreams;
    private starting?: Promise<void>;
    private buffer = Buffer.alloc(0);
    private id = 0;
    private pending = new Map<
        number,
        {
            resolve: (v: any) => void;
            reject: (e: Error) => void;
            timer: ReturnType<typeof setTimeout>;
        }
    >();
    private workspace = "";
    private uri = "";
    private version = 0;
    private code = "";
    private quest = "";
    private diagnostics: any[] = [];
    private diagnosticVersion = 0;
    private ready = false;
    private queue = Promise.resolve();
    private lastError = "";
    constructor(private home: string) {}
    async available() {
        try {
            await access(join(this.home, "plugins"));
            return true;
        } catch {
            return false;
        }
    }
    private send(message: any) {
        const b = Buffer.from(JSON.stringify({ jsonrpc: "2.0", ...message }));
        this.process?.stdin.write(
            Buffer.concat([
                Buffer.from(`Content-Length: ${b.length}\r\n\r\n`),
                b,
            ]),
        );
    }
    private notify(method: string, params: any) {
        this.send({ method, params });
    }
    private request(
        method: string,
        params: any,
        timeout = 15000,
    ): Promise<any> {
        return new Promise((resolve, reject) => {
            const id = ++this.id;
            const timer = setTimeout(() => {
                this.pending.delete(id);
                reject(Error("Java language server request timed out"));
            }, timeout);
            this.pending.set(id, { resolve, reject, timer });
            this.send({ id, method, params });
        });
    }
    private receive(chunk: Buffer) {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        while (true) {
            const end = this.buffer.indexOf("\r\n\r\n");
            if (end < 0) return;
            const len = Number(
                /Content-Length:\s*(\d+)/i.exec(
                    this.buffer.subarray(0, end).toString(),
                )?.[1],
            );
            if (!Number.isFinite(len) || len > 20_000_000) {
                this.process?.kill();
                return;
            }
            if (this.buffer.length < end + 4 + len) return;
            const payload = this.buffer.subarray(end + 4, end + 4 + len);
            this.buffer = this.buffer.subarray(end + 4 + len);
            try {
                this.handle(JSON.parse(payload.toString()));
            } catch {}
        }
    }
    private handle(m: any) {
        if (m.method && m.id !== undefined) {
            let result: any = null;
            if (m.method === "workspace/configuration")
                result = (m.params?.items ?? []).map(() => ({}));
            if (m.method === "workspace/workspaceFolders")
                result = [
                    {
                        uri: pathToFileURL(this.workspace).href,
                        name: "Runeforge",
                    },
                ];
            if (m.method === "workspace/applyEdit") result = { applied: false };
            this.send({ id: m.id, result });
            return;
        }
        if (m.id !== undefined) {
            const p = this.pending.get(m.id);
            if (p) {
                clearTimeout(p.timer);
                this.pending.delete(m.id);
                m.error
                    ? p.reject(Error(m.error.message))
                    : p.resolve(m.result);
            }
            return;
        }
        if (
            m.method === "textDocument/publishDiagnostics" &&
            m.params?.uri === this.uri
        ) {
            if (
                m.params.version !== undefined &&
                m.params.version !== this.version
            )
                return;
            this.diagnostics = m.params.diagnostics ?? [];
            this.diagnosticVersion = this.version;
        }
        if (
            m.method === "language/status" &&
            ["ServiceReady", "Started"].includes(m.params?.type)
        )
            this.ready = true;
    }
    private async start() {
        if (this.starting) return this.starting;
        this.starting = (async () => {
            const launcher = (await readdir(join(this.home, "plugins"))).find(
                (n) => /^org\.eclipse\.equinox\.launcher_.*\.jar$/.test(n),
            );
            if (!launcher) throw Error("JDT LS launcher not found");
            const configs = await readdir(this.home);
            const preferred =
                process.platform === "darwin"
                    ? process.arch === "arm64"
                        ? "config_mac_arm"
                        : "config_mac"
                    : process.platform === "win32"
                      ? "config_win"
                      : process.arch === "arm64"
                        ? "config_linux_arm"
                        : "config_linux";
            const config = configs.includes(preferred)
                ? preferred
                : process.platform === "darwin" &&
                    configs.includes("config_mac")
                  ? "config_mac"
                  : preferred;
            await access(join(this.home, config));
            this.workspace = await mkdtemp(join(tmpdir(), "runeforge-jdt-"));
            const project = join(this.workspace, "project");
            await mkdir(join(project, "src"), { recursive: true });
            await writeFile(
                join(project, ".project"),
                '<?xml version="1.0"?><projectDescription><name>Runeforge</name><buildSpec><buildCommand><name>org.eclipse.jdt.core.javabuilder</name><arguments/></buildCommand></buildSpec><natures><nature>org.eclipse.jdt.core.javanature</nature></natures></projectDescription>',
            );
            await writeFile(
                join(project, ".classpath"),
                '<?xml version="1.0"?><classpath><classpathentry kind="src" path="src"/><classpathentry kind="con" path="org.eclipse.jdt.launching.JRE_CONTAINER"/><classpathentry kind="output" path="bin"/></classpath>',
            );
            const source = join(project, "src", "Main.java");
            await writeFile(source, "public class Main {}");
            this.uri = pathToFileURL(source).href;
            const p = spawn(
                process.env.JDTLS_JAVA ?? "java",
                [
                    "-Declipse.application=org.eclipse.jdt.ls.core.id1",
                    "-Dosgi.bundles.defaultStartLevel=4",
                    "-Declipse.product=org.eclipse.jdt.ls.core.product",
                    "-Dlog.level=ERROR",
                    "-Xmx1536m",
                    "--add-modules=ALL-SYSTEM",
                    "--add-opens",
                    "java.base/java.util=ALL-UNNAMED",
                    "--add-opens",
                    "java.base/java.lang=ALL-UNNAMED",
                    "-jar",
                    join(this.home, "plugins", launcher),
                    "-configuration",
                    join(this.home, config),
                    "-data",
                    join(this.workspace, "metadata"),
                ],
                { stdio: ["pipe", "pipe", "pipe"] },
            );
            this.process = p;
            p.stdout.on("data", (b) => this.receive(b));
            p.stderr.on("data", (b) => {
                this.lastError = String(b).slice(-1000);
            });
            p.stdin.on("error", () => {});
            p.on("error", (e) => this.fail(e));
            p.on("exit", () =>
                this.fail(Error("JDT LS exited: " + this.lastError)),
            );
            const rootUri = pathToFileURL(project).href;
            await this.request(
                "initialize",
                {
                    processId: process.pid,
                    rootUri,
                    workspaceFolders: [{ uri: rootUri, name: "Runeforge" }],
                    capabilities: {
                        workspace: {
                            workspaceFolders: true,
                            configuration: true,
                        },
                        textDocument: {
                            completion: {
                                completionItem: {
                                    snippetSupport: true,
                                    documentationFormat: [
                                        "markdown",
                                        "plaintext",
                                    ],
                                },
                            },
                            hover: { contentFormat: ["markdown", "plaintext"] },
                            publishDiagnostics: { versionSupport: true },
                        },
                    },
                    initializationOptions: {
                        workspaceFolders: [rootUri],
                        settings: {
                            java: {
                                import: {
                                    maven: { enabled: false },
                                    gradle: { enabled: false },
                                },
                                autobuild: { enabled: true },
                            },
                        },
                    },
                },
                60000,
            );
            this.notify("initialized", {});
            this.ready = true;
        })().catch((e) => {
            this.lastError = String(e);
            this.process?.kill();
            throw e;
        });
        return this.starting;
    }
    private fail(e: Error) {
        this.ready = false;
        for (const p of this.pending.values()) {
            clearTimeout(p.timer);
            p.reject(e);
        }
        this.pending.clear();
        this.lastError = e.message;
    }
    async status() {
        return {
            available: await this.available(),
            ready: this.ready,
            error: this.lastError,
        };
    }
    async query(kind: string, quest: string, code: string, position?: any) {
        if (!(await this.available()))
            return { available: false, ready: false, value: null };
        const job = this.queue.then(async () => {
            await this.start();
            if (this.quest !== quest) {
                if (this.version)
                    this.notify("textDocument/didClose", {
                        textDocument: { uri: this.uri },
                    });
                this.quest = quest;
                this.code = code;
                this.version++;
                this.diagnostics = [];
                this.diagnosticVersion = 0;
                this.notify("textDocument/didOpen", {
                    textDocument: {
                        uri: this.uri,
                        languageId: "java",
                        version: this.version,
                        text: code,
                    },
                });
            } else if (this.code !== code) {
                this.code = code;
                this.version++;
                this.diagnostics = [];
                this.diagnosticVersion = 0;
                this.notify("textDocument/didChange", {
                    textDocument: { uri: this.uri, version: this.version },
                    contentChanges: [{ text: code }],
                });
            }
            if (kind === "diagnostics") {
                for (
                    let i = 0;
                    i < 12 && this.diagnosticVersion !== this.version;
                    i++
                )
                    await new Promise((r) => setTimeout(r, 100));
                return {
                    available: true,
                    ready: this.diagnosticVersion === this.version,
                    value:
                        this.diagnosticVersion === this.version
                            ? this.diagnostics
                            : null,
                };
            }
            const value = await this.request("textDocument/" + kind, {
                textDocument: { uri: this.uri },
                position,
            });
            return { available: true, ready: this.ready, value };
        });
        this.queue = job.then(
            () => {},
            () => {},
        );
        try {
            return await job;
        } catch (e) {
            return {
                available: true,
                ready: false,
                value: null,
                error: String(e),
            };
        }
    }
    async close() {
        this.process?.kill();
        if (this.workspace)
            await rm(this.workspace, { recursive: true, force: true }).catch(
                () => {},
            );
    }
}
