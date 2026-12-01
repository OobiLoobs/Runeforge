import { MentorChat } from "./mentor-chat";
import {
    Component,
    signal,
    computed,
    AfterViewChecked,
    OnInit,
    OnDestroy,
    provideZonelessChangeDetection,
    HostListener,
} from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { FormsModule } from "@angular/forms";

interface Quest {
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
    hints: string[];
    sections?: {
        title: string;
        text: string;
        code?: string;
        question?: string;
    }[];
}
interface Chapter {
    id: number;
    title: string;
    description: string;
}
interface Progress {
    code: string;
    completed: boolean;
    attempts: number;
    updatedAt: string;
    hintsRevealed?: number;
}
interface Result {
    ok: boolean;
    phase: string;
    output: string;
    tests: { name: string; passed: boolean }[];
    progress: Record<string, Progress>;
}
let monacoPromise: Promise<any> | undefined;
function loadMonaco() {
    return (monacoPromise ??= new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/assets/monaco/vs/loader.js";
        script.onerror = reject;
        script.onload = () => {
            const w = window as any;
            w.require.config({ paths: { vs: "/assets/monaco/vs" } });
            w.require(
                ["vs/editor/editor.main"],
                () => resolve(w.monaco),
                reject,
            );
        };
        document.head.appendChild(script);
    }));
}
async function api<T>(path: string, body?: unknown): Promise<T> {
    const r = await fetch(
        "/api/" + path,
        body === undefined
            ? {}
            : {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(body),
              },
    );
    if (!r.ok) throw Error(await r.text());
    return r.json();
}
@Component({
    selector: "realm-app",
    standalone: true,
    imports: [MentorChat, FormsModule],
    templateUrl: "./app.html",
})
class App implements OnInit, AfterViewChecked, OnDestroy {
    navigationCollapsed = signal(this.readNavigationPreference());
    private readNavigationPreference(): boolean {
        try {
            return (
                localStorage.getItem("runeforge.navigation.v1") === "collapsed"
            );
        } catch {
            return false;
        }
    }
    toggleNavigation() {
        this.navigationCollapsed.update((value) => !value);
        try {
            localStorage.setItem(
                "runeforge.navigation.v1",
                this.navigationCollapsed() ? "collapsed" : "expanded",
            );
        } catch {
            /* optional preference */
        }
    }
    lessonCollapsed = signal(false);
    mentorRevision = signal(0);
    workspaceTab = signal<"lesson" | "mentor">("lesson");
    split = signal(38);
    private resultCode = signal<string | null>(null);
    mentorResults = computed(() =>
        this.result() && this.resultCode() === this.code()
            ? JSON.stringify({
                  ok: this.result()!.ok,
                  phase: this.result()!.phase,
                  output: this.result()!.output,
                  tests: this.result()!.tests,
              })
            : "",
    );
    private layoutLoaded = false;
    private restoreWorkspaceLayout() {
        if (this.layoutLoaded) return;
        this.layoutLoaded = true;
        try {
            const data = JSON.parse(
                localStorage.getItem("runeforge.workspace.v1") ?? "{}",
            );
            if (typeof data.split === "number" && Number.isFinite(data.split))
                this.split.set(Math.max(25, Math.min(70, data.split)));
            if (typeof data.collapsed === "boolean")
                this.lessonCollapsed.set(data.collapsed);
        } catch {
            /* optional preference */
        }
    }
    private saveWorkspaceLayout() {
        try {
            localStorage.setItem(
                "runeforge.workspace.v1",
                JSON.stringify({
                    split: this.split(),
                    collapsed: this.lessonCollapsed(),
                }),
            );
        } catch {
            /* optional preference */
        }
    }
    toggleLesson() {
        this.lessonCollapsed.update((v) => !v);
        this.saveWorkspaceLayout();
    }
    selectWorkspaceTab(tab: "lesson" | "mentor") {
        this.workspaceTab.set(tab);
        if (this.lessonCollapsed()) {
            this.lessonCollapsed.set(false);
            this.saveWorkspaceLayout();
        }
    }
    startResize(event: PointerEvent) {
        if (event.button !== 0) return;
        const target = event.currentTarget as HTMLElement;
        target.setPointerCapture(event.pointerId);
        event.preventDefault();
    }
    moveResize(event: PointerEvent) {
        const target = event.currentTarget as HTMLElement;
        if (!target.hasPointerCapture(event.pointerId)) return;
        const rect = target.parentElement?.getBoundingClientRect();
        if (rect && rect.width > 0)
            this.split.set(
                Math.max(
                    25,
                    Math.min(
                        70,
                        ((event.clientX - rect.left) / rect.width) * 100,
                    ),
                ),
            );
    }
    endResize(event: PointerEvent) {
        const target = event.currentTarget as HTMLElement;
        if (target.hasPointerCapture(event.pointerId))
            target.releasePointerCapture(event.pointerId);
        this.saveWorkspaceLayout();
    }
    resizeKey(event: KeyboardEvent) {
        let value = this.split();
        if (event.key === "ArrowLeft") value -= 3;
        else if (event.key === "ArrowRight") value += 3;
        else if (event.key === "Home") value = 25;
        else if (event.key === "End") value = 70;
        else return;
        event.preventDefault();
        this.split.set(Math.max(25, Math.min(70, value)));
        this.saveWorkspaceLayout();
    }

    page = signal("home");
    quests = signal<Quest[]>([]);
    chapters = signal<Chapter[]>([]);
    progress = signal<Record<string, Progress>>({});
    storage = signal("");
    selected = signal<Quest | null>(null);
    code = signal("");
    result = signal<Result | null>(null);
    busy = signal(false);
    error = signal("");
    saved = signal("");

    profile = signal("learner");
    aiEnabled = signal(false);
    codexQuery = signal("");
    codexExpanded = signal<string[]>([]);
    devOpen = signal(false);
    devMessage = signal("");
    mentorBusy = signal(false);
    editor: any;
    model: any;
    monaco: any;
    editorHost?: HTMLElement;
    editorLoading = false;
    fallback = signal(false);
    timer?: ReturnType<typeof setTimeout>;
    diagnosticTimer?: ReturnType<typeof setTimeout>;
    saveQueue = Promise.resolve();
    providers: any[] = [];
    generation = 0;
    switching = signal(false);
    profileOpen = signal(false);
    celebration = signal<{
        title: string;
        xp: number;
        levelUp: boolean;
        preview?: boolean;
    } | null>(null);
    languageStatus = signal("Java tools: checking");
    chapterTarget: number | null = null;
    revealedHints = computed(() => {
        const q = this.selected();
        return q
            ? q.hints.slice(0, this.progress()[q.id]?.hintsRevealed ?? 0)
            : [];
    });
    hintsExhausted = computed(
        () =>
            this.revealedHints().length >= (this.selected()?.hints.length ?? 0),
    );
    codexMatches = computed(() => {
        const terms = this.codexQuery()
            .trim()
            .toLowerCase()
            .split(/\s+/)
            .filter(Boolean);
        return this.done().filter((q) => {
            const text = [
                q.title,
                q.concept,
                q.lesson,
                q.example,
                ...(q.sections ?? []).flatMap((s) => [
                    s.title,
                    s.text,
                    s.code ?? "",
                    s.question ?? "",
                ]),
            ]
                .join(" ")
                .toLowerCase();
            return terms.every((t) => text.includes(t));
        });
    });
    done = computed(() =>
        this.quests().filter((q) => this.progress()[q.id]?.completed),
    );
    xp = computed(() => this.done().reduce((s, q) => s + q.xp, 0));
    level = computed(() => 1 + Math.floor(this.xp() / 250));
    rank = computed(() => {
        const l = this.level();
        return l >= 50
            ? "Ascendant"
            : l >= 40
              ? "Grandmaster"
              : l >= 30
                ? "Master"
                : l >= 20
                  ? "Expert"
                  : l >= 15
                    ? "Journeyman"
                    : l >= 10
                      ? "Adept"
                      : l >= 5
                        ? "Apprentice"
                        : "Initiate";
    });
    percent = computed(() =>
        Math.round(
            (100 * this.done().length) / Math.max(1, this.quests().length),
        ),
    );
    current = computed(
        () =>
            this.quests().find((q) => !this.progress()[q.id]?.completed) ??
            this.quests().at(-1),
    );
    index = computed(() =>
        this.quests().findIndex((q) => q.id === this.selected()?.id),
    );
    previous = computed(() => this.quests()[this.index() - 1]);
    next = computed(() => this.quests()[this.index() + 1]);
    locked = computed(
        () => this.busy() || this.mentorBusy() || this.switching(),
    );
    async ngOnInit() {
        this.restoreWorkspaceLayout();
        try {
            const [c, p] = await Promise.all([
                api<{ quests: Quest[]; chapters: Chapter[] }>("course"),
                api<{
                    progress: Record<string, Progress>;
                    storage: string;
                    profile: string;
                    aiEnabled: boolean;
                }>("progress"),
            ]);
            this.quests.set(c.quests);
            this.chapters.set(c.chapters);
            this.progress.set(p.progress);
            this.storage.set(p.storage);
            this.profile.set(p.profile);
            this.aiEnabled.set(p.aiEnabled);
        } catch (e) {
            this.error.set(String(e));
        }
        try {
            const s = await api<any>("java/status");
            this.languageStatus.set(
                s.available
                    ? "Java tools: ready to start"
                    : "Java tools: setup needed",
            );
        } catch {
            this.languageStatus.set("Java tools: unavailable");
        }
    }
    chapterQuests(id: number) {
        return this.quests().filter((q) => q.chapter === id);
    }
    async navigate(page: string, chapter?: number) {
        if (this.locked()) return;
        this.switching.set(true);
        this.editor?.updateOptions({ readOnly: true });
        try {
            if (!(await this.flush())) return;
            this.disposeEditor();
            this.profileOpen.set(false);
            this.celebration.set(null);
            this.chapterTarget = chapter ?? null;
            this.page.set(page);
            this.error.set("");
            if (chapter !== undefined)
                setTimeout(() => this.scrollChapter(), 0);
            else window.scrollTo(0, 0);
        } finally {
            this.switching.set(false);
            this.editor?.updateOptions({ readOnly: false });
        }
    }
    scrollChapter() {
        if (this.chapterTarget === null) return;
        const el = document.getElementById("chapter-" + this.chapterTarget);
        if (el) {
            el.scrollIntoView({ block: "start", behavior: "auto" });
            el.focus({ preventScroll: true });
            this.chapterTarget = null;
        }
    }
    async open(q: Quest) {
        if (this.locked()) return;
        this.switching.set(true);
        this.editor?.updateOptions({ readOnly: true });
        try {
            if (!(await this.flush())) return;
            this.disposeEditor();
            this.selected.set(q);
            this.workspaceTab.set("lesson");
            this.code.set(this.progress()[q.id]?.code ?? q.starter);
            this.result.set(null);

            this.saved.set("");
            this.error.set("");
            this.fallback.set(false);
            this.celebration.set(null);
            this.profileOpen.set(false);
            this.page.set("quest");
            document.querySelector(".lesson")?.scrollTo(0, 0);
            window.scrollTo(0, 0);
        } finally {
            this.switching.set(false);
            this.editor?.updateOptions({ readOnly: false });
            this.mountEditor();
        }
    }
    disposeEditor() {
        this.generation++;
        clearTimeout(this.diagnosticTimer);
        this.editor?.dispose();
        this.model?.dispose();
        this.editor = undefined;
        this.model = undefined;
        this.editorHost = undefined;
    }
    ngAfterViewChecked() {
        this.scrollChapter();
        this.mountEditor();
    }
    mountEditor() {
        const host = document.getElementById("editor");
        if (
            this.page() !== "quest" ||
            !host ||
            host === this.editorHost ||
            this.editorLoading ||
            this.fallback()
        )
            return;
        this.editorLoading = true;
        const generation = this.generation;
        loadMonaco()
            .then((m) => {
                if (
                    !host.isConnected ||
                    generation !== this.generation ||
                    this.page() !== "quest"
                )
                    return;
                this.monaco = m;
                this.installProviders(m);
                this.editorHost = host;
                this.model = m.editor.createModel(
                    this.code(),
                    "java",
                    m.Uri.parse(
                        "inmemory://runeforge/" +
                            this.selected()?.id +
                            "/Main.java",
                    ),
                );
                this.editor = m.editor.create(host, {
                    model: this.model,
                    theme: "twilight-grove",
                    automaticLayout: true,
                    fixedOverflowWidgets: true,
                    hover: { enabled: true, above: false, sticky: true },
                    minimap: { enabled: false },
                    fontFamily: "JetBrains Mono, Menlo, monospace",
                    fontSize: 14,
                    lineHeight: 24,
                    padding: { top: 16 },
                    tabSize: 4,
                    scrollBeyondLastLine: false,
                    bracketPairColorization: { enabled: true },
                    quickSuggestions: true,
                    wordBasedSuggestions: "currentDocument",
                    formatOnPaste: false,
                    readOnly: this.busy() || this.switching(),
                });
                this.editor.onDidChangeModelContent(() =>
                    this.changed(this.model.getValue()),
                );
                this.editor.addCommand(
                    m.KeyMod.CtrlCmd | m.KeyCode.Enter,
                    () => void this.run(false),
                );
                this.editor.addCommand(
                    m.KeyMod.CtrlCmd | m.KeyMod.Shift | m.KeyCode.Enter,
                    () => void this.run(true),
                );
                this.scheduleDiagnostics();
            })
            .catch(() => {
                if (generation === this.generation) this.fallback.set(true);
            })
            .finally(() => {
                this.editorLoading = false;
                if (generation !== this.generation) this.mountEditor();
            });
    }
    installProviders(m: any) {
        if (this.providers.length) return;
        m.editor.defineTheme("twilight-grove", {
            base: "vs-dark",
            inherit: true,
            rules: [
                { token: "keyword", foreground: "AE9ACD" },
                { token: "comment", foreground: "9699A8" },
                { token: "string", foreground: "83AC96" },
                { token: "number", foreground: "C8AF7D" },
            ],
            colors: {
                "editor.background": "#121419",
                "editor.foreground": "#E3E2E9",
                "editorLineNumber.foreground": "#9699A8",
                "editorCursor.foreground": "#AE9ACD",
                "editor.selectionBackground": "#49415D",
                "editor.lineHighlightBackground": "#1B1E26",
                "editorError.foreground": "#C98B96",
                "editorWarning.foreground": "#C8AF7D",
            },
        });
        const range = (r: any) =>
            new m.Range(
                r.start.line + 1,
                r.start.character + 1,
                r.end.line + 1,
                r.end.character + 1,
            );
        const request = async (
            model: any,
            pos: any,
            kind: string,
            token?: any,
        ) => {
            if (model !== this.model) return null;
            const q = this.selected();
            const version = model.getVersionId();
            try {
                const r = await api<any>("java/" + kind, {
                    code: model.getValue(),
                    questId: q?.id,
                    position: {
                        line: pos.lineNumber - 1,
                        character: pos.column - 1,
                    },
                });
                if (
                    token?.isCancellationRequested ||
                    model !== this.model ||
                    model.getVersionId() !== version
                )
                    return null;
                this.languageStatus.set(
                    r.error
                        ? "Java tools: restart/check setup"
                        : r.available
                          ? "Java tools: " +
                            (r.ready ? "connected" : "warming up")
                          : "Java tools: setup needed",
                );
                return r.value;
            } catch {
                this.languageStatus.set("Java tools: unavailable");
                return null;
            }
        };
        this.providers.push(
            m.languages.registerCompletionItemProvider("java", {
                triggerCharacters: [".", "@"],
                provideCompletionItems: async (
                    model: any,
                    pos: any,
                    _context: any,
                    token: any,
                ) => {
                    const data = await request(model, pos, "completion", token);
                    const items = Array.isArray(data)
                        ? data
                        : (data?.items ?? []);
                    const w = model.getWordUntilPosition(pos);
                    const defaultRange = new m.Range(
                        pos.lineNumber,
                        w.startColumn,
                        pos.lineNumber,
                        w.endColumn,
                    );
                    const kinds = [
                        "Text",
                        "Method",
                        "Function",
                        "Constructor",
                        "Field",
                        "Variable",
                        "Class",
                        "Interface",
                        "Module",
                        "Property",
                        "Unit",
                        "Value",
                        "Enum",
                        "Keyword",
                        "Snippet",
                        "Color",
                        "File",
                        "Reference",
                        "Folder",
                        "EnumMember",
                        "Constant",
                        "Struct",
                        "Event",
                        "Operator",
                        "TypeParameter",
                    ];
                    return {
                        suggestions: items.map((i: any) => ({
                            label: i.label,
                            kind:
                                m.languages.CompletionItemKind[
                                    kinds[(i.kind ?? 1) - 1]
                                ] ?? m.languages.CompletionItemKind.Text,
                            detail: i.detail,
                            documentation:
                                typeof i.documentation === "string"
                                    ? i.documentation
                                    : i.documentation?.value,
                            insertText:
                                i.textEdit?.newText ?? i.insertText ?? i.label,
                            insertTextRules:
                                i.insertTextFormat === 2
                                    ? m.languages.CompletionItemInsertTextRule
                                          .InsertAsSnippet
                                    : undefined,
                            range: i.textEdit?.range
                                ? range(i.textEdit.range)
                                : i.textEdit?.replace
                                  ? range(i.textEdit.replace)
                                  : defaultRange,
                            additionalTextEdits: i.additionalTextEdits?.map(
                                (e: any) => ({
                                    range: range(e.range),
                                    text: e.newText,
                                }),
                            ),
                            sortText: i.sortText,
                            filterText: i.filterText,
                        })),
                    };
                },
            }),
        );
        this.providers.push(
            m.languages.registerHoverProvider("java", {
                provideHover: async (model: any, pos: any, token: any) => {
                    const h = await request(model, pos, "hover", token);
                    if (!h) return null;
                    const values = Array.isArray(h.contents)
                        ? h.contents
                        : [h.contents];
                    return {
                        contents: values.filter(Boolean).map((v: any) => ({
                            value:
                                typeof v === "string"
                                    ? v
                                    : v.language
                                      ? "```" +
                                        v.language +
                                        "\n" +
                                        v.value +
                                        "\n```"
                                      : v.value,
                            isTrusted: false,
                        })),
                        range: h.range ? range(h.range) : undefined,
                    };
                },
            }),
        );
    }
    scheduleDiagnostics() {
        clearTimeout(this.diagnosticTimer);
        const model = this.model;
        if (!model) return;
        const version = model.getVersionId();
        this.diagnosticTimer = setTimeout(async () => {
            try {
                const r = await api<any>("java/diagnostics", {
                    code: model.getValue(),
                    questId: this.selected()?.id,
                });
                if (model !== this.model || version !== model.getVersionId())
                    return;
                this.languageStatus.set(
                    r.error
                        ? "Java tools: restart/check setup"
                        : r.available
                          ? "Java tools: " +
                            (r.ready ? "connected" : "warming up")
                          : "Java tools: setup needed",
                );
                if (r.value)
                    this.monaco.editor.setModelMarkers(
                        model,
                        "java-ls",
                        r.value.map((d: any) => ({
                            startLineNumber: d.range.start.line + 1,
                            startColumn: d.range.start.character + 1,
                            endLineNumber: d.range.end.line + 1,
                            endColumn: d.range.end.character + 1,
                            message: d.message,
                            severity:
                                ({ 1: 8, 2: 4, 3: 2, 4: 1 } as any)[
                                    d.severity
                                ] ?? 2,
                            source: "Java",
                        })),
                    );
                if (r.available && !r.ready && !r.error)
                    this.scheduleDiagnostics();
            } catch {
                this.languageStatus.set("Java tools: unavailable");
            }
        }, 650);
    }
    changed(value: string) {
        this.code.set(value);
        this.saved.set("Saving…");
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.flush(), 650);
        this.scheduleDiagnostics();
    }
    async flush(): Promise<boolean> {
        clearTimeout(this.timer);
        const q = this.selected();
        if (!q || this.page() !== "quest") return true;
        const code = this.code();
        const job = this.saveQueue.then(async () => {
            await api("quests/" + q.id + "/save", { code });
            this.progress.update((p) => ({
                ...p,
                [q.id]: {
                    ...p[q.id],
                    code,
                    completed: p[q.id]?.completed ?? false,
                    attempts: p[q.id]?.attempts ?? 0,
                    updatedAt: new Date().toISOString(),
                },
            }));
            if (this.selected()?.id === q.id && this.code() === code)
                this.saved.set("Saved locally");
        });
        this.saveQueue = job.catch(() => {});
        try {
            await job;
            return true;
        } catch (e) {
            this.saved.set("Save failed");
            this.error.set(String(e));
            return false;
        }
    }
    async run(submit: boolean) {
        const q = this.selected();
        if (!q || this.locked()) return;
        this.busy.set(true);
        this.editor?.updateOptions({ readOnly: true });
        this.error.set("");
        this.result.set(null);
        const wasComplete = !!this.progress()[q.id]?.completed,
            oldLevel = this.level();
        try {
            if (!(await this.flush())) return;
            const r = await api<Result>("quests/" + q.id + "/execute", {
                code: this.code(),
                submit,
            });
            this.result.set(r);
            this.resultCode.set(this.code());
            this.progress.set(r.progress);
            this.saved.set("Saved locally");
            if (submit && r.ok && !wasComplete)
                this.celebration.set({
                    title: q.title,
                    xp: q.xp,
                    levelUp: this.level() > oldLevel,
                });
        } catch (e) {
            this.error.set(String(e));
        } finally {
            this.busy.set(false);
            this.editor?.updateOptions({ readOnly: false });
        }
    }

    async ask() {
        const q = this.selected();
        if (!q || this.locked() || this.hintsExhausted()) return;
        this.mentorBusy.set(true);
        try {
            if (!(await this.flush())) return;
            const r = await api<{ progress: Record<string, Progress> }>(
                "quests/" + q.id + "/hint",
                {},
            );
            this.progress.set(r.progress);
        } catch (e) {
            this.error.set(String(e));
        } finally {
            this.mentorBusy.set(false);
        }
    }
    expandCodex() {
        this.codexExpanded.set(this.codexMatches().map((q) => q.id));
    }
    toggleCodex(id: string) {
        this.codexExpanded.update((a) =>
            a.includes(id) ? a.filter((x) => x !== id) : [...a, id],
        );
    }
    searchCodex(query: string) {
        this.codexQuery.set(query);
        this.codexExpanded.set(
            query.trim() ? this.codexMatches().map((q) => q.id) : [],
        );
    }
    devTarget() {
        return this.page() === "quest"
            ? (this.selected() ?? this.current())
            : this.current();
    }
    previewReward(levelUp = false) {
        if (this.profile() !== "developer") return;
        const q = this.devTarget();
        if (q) {
            this.devOpen.set(false);
            this.celebration.set({
                title: q.title,
                xp: q.xp,
                levelUp,
                preview: true,
            });
        }
    }
    async devAction(action: string) {
        if (this.profile() !== "developer" || this.locked()) return;
        const q = this.devTarget();
        if (
            ["reset", "reset-all", "seed"].includes(action) &&
            !confirm(
                "Replace developer test progress? Learner progress is unaffected.",
            )
        )
            return;
        this.switching.set(true);
        this.editor?.updateOptions({ readOnly: true });
        this.devMessage.set("");
        try {
            if (!(await this.flush())) return;
            const before = this.level(),
                beforeXP = this.xp(),
                wasComplete = q ? !!this.progress()[q.id]?.completed : false;
            const r = await api<{
                progress: Record<string, Progress>;
                code?: string;
            }>("developer/action", { action, id: q?.id });
            this.progress.set(r.progress);
            if (action === "reference" && q && r.code !== undefined) {
                if (this.page() !== "quest") {
                    this.switching.set(false);
                    await this.open(q);
                    this.switching.set(true);
                }
                if (this.editor) this.editor.setValue(r.code);
                else this.changed(r.code);
                await this.flush();
                this.devMessage.set("Reference solution loaded.");
                this.devOpen.set(false);
            } else if (
                this.page() === "quest" &&
                this.selected() &&
                ["reset", "reset-all", "seed"].includes(action)
            ) {
                const current = this.selected()!;
                this.disposeEditor();
                this.code.set(r.progress[current.id]?.code ?? current.starter);
                this.saved.set("");
                this.result.set(null);
                this.mentorRevision.update((v) => v + 1);

                this.mountEditor();
            }
            if (action === "complete" && q && !wasComplete) {
                this.devOpen.set(false);
                this.celebration.set({
                    title: q.title,
                    xp: q.xp,
                    levelUp: this.level() > before,
                });
            } else if (action === "level-up") {
                if (this.level() > before) {
                    this.devOpen.set(false);
                    this.celebration.set({
                        title: "Developer level-up",
                        xp: this.xp() - beforeXP,
                        levelUp: true,
                    });
                } else
                    this.devMessage.set(
                        "No additional level is reachable with the released quests. Preview level-up instead.",
                    );
            } else if (action !== "reference")
                this.devMessage.set("Developer progress updated.");
        } catch (e) {
            this.error.set(String(e));
            this.devMessage.set(String(e));
        } finally {
            this.switching.set(false);
            this.editor?.updateOptions({ readOnly: false });
        }
    }
    reset() {
        const q = this.selected();
        if (
            !q ||
            this.locked() ||
            !confirm("Replace your current code with starter code?")
        )
            return;
        if (this.editor) this.editor.setValue(q.starter);
        else this.changed(q.starter);
    }
    @HostListener("document:keydown.escape") escape() {
        this.profileOpen.set(false);
        this.celebration.set(null);
        this.devOpen.set(false);
    }
    @HostListener("window:beforeunload", ["$event"]) beforeUnload(
        e: BeforeUnloadEvent,
    ) {
        if (this.saved() === "Saving…" || this.saved() === "Save failed") {
            e.preventDefault();
            e.returnValue = "";
        }
    }
    ngOnDestroy() {
        this.disposeEditor();
        this.providers.forEach((p) => p.dispose());
        clearTimeout(this.timer);
    }
}
bootstrapApplication(App, {
    providers: [provideZonelessChangeDetection()],
}).catch(console.error);
