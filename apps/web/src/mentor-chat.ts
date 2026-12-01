import {
    Component,
    Input,
    Output,
    EventEmitter,
    OnChanges,
    OnDestroy,
    SimpleChanges,
    signal,
    computed,
    ElementRef,
    ViewChild,
} from "@angular/core";
import { marked, Renderer } from "marked";

const renderer = new Renderer();
// Model output must not load remote images or inject raw HTML. Angular also sanitizes innerHTML.
renderer.image = () => "";
renderer.html = () => "";

type Mode = "hint" | "question" | "solution";
interface Message {
    id: string;
    role: "user" | "assistant";
    content: string;
    mode: Mode;
    createdAt: string;
    guarded?: boolean;
}
interface Thread {
    messages: Message[];
    archivedCount: number;
}
async function request<T>(path: string, body?: unknown): Promise<T> {
    const response = await fetch(
        "/api/" + path,
        body === undefined
            ? {}
            : {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(body),
              },
    );
    if (!response.ok) {
        let message = `Request failed (${response.status})`;
        try {
            const data = await response.json();
            if (typeof data.message === "string") message = data.message;
        } catch {
            /* retain default */
        }
        throw new Error(message);
    }
    return response.json();
}
@Component({
    selector: "realm-mentor-chat",
    standalone: true,
    templateUrl: "./mentor-chat.html",
})
export class MentorChat implements OnChanges, OnDestroy {
    @Input({ required: true }) questId = "";
    @Input() code = "";
    @Input() results = "";
    @Input() enabled = false;
    @Input() visible = false;
    @Input() locked = false;
    @Output() working = new EventEmitter<boolean>();
    @ViewChild("transcript") transcript?: ElementRef<HTMLElement>;
    messages = signal<Message[]>([]);
    archivedCount = signal(0);
    draft = signal("");
    busy = signal(false);
    ready = signal(false);
    error = signal("");
    pending = signal("");
    rendered = computed(() =>
        this.messages().map((m) => ({
            ...m,
            html:
                m.role === "assistant"
                    ? marked.parse(m.content, {
                          async: false,
                          gfm: true,
                          breaks: false,
                          renderer,
                      })
                    : "",
        })),
    );
    private generation = 0;
    private scrollTimer?: ReturnType<typeof setTimeout>;
    ngOnChanges(changes: SimpleChanges) {
        if (changes["questId"]) {
            this.draft.set("");
            void this.load();
        } else if (changes["visible"] && this.visible) {
            this.scrollToEnd();
        }
    }
    private path(suffix = "") {
        return (
            "quests/" + encodeURIComponent(this.questId) + "/mentor" + suffix
        );
    }
    private setThread(thread: Thread) {
        this.messages.set(thread.messages);
        this.archivedCount.set(thread.archivedCount);
        this.scrollToEnd();
    }
    scrollToEnd() {
        clearTimeout(this.scrollTimer);
        this.scrollTimer = setTimeout(() => {
            const el = this.transcript?.nativeElement;
            if (el) el.scrollTop = el.scrollHeight;
        }, 0);
    }
    async load() {
        const generation = ++this.generation;
        this.ready.set(false);
        this.messages.set([]);
        this.archivedCount.set(0);
        this.error.set("");
        try {
            const thread = await request<Thread>(this.path());
            if (generation === this.generation) {
                this.setThread(thread);
                this.ready.set(true);
            }
        } catch (e) {
            if (generation === this.generation)
                this.error.set((e as Error).message);
        }
    }
    async send(mode: Mode) {
        if (!this.enabled || this.locked || this.busy() || !this.ready())
            return;
        const question = mode === "question" ? this.draft().trim() : "";
        if (mode === "question" && (!question || question.length > 2000))
            return;
        if (
            mode === "solution" &&
            !confirm(
                "Reveal a worked solution? This may spoil the quest. It will not complete the quest or award XP.",
            )
        )
            return;
        const generation = this.generation;
        const body = {
            mode,
            question,
            confirmSolution: mode === "solution",
            code: this.code,
            results:
                this.results ||
                "No matching current-code test snapshot supplied",
        };
        this.error.set("");
        this.busy.set(true);
        this.working.emit(true);
        this.pending.set(
            question ||
                (mode === "solution"
                    ? "Explain a worked solution."
                    : "Give me a small hint about my current attempt."),
        );
        this.scrollToEnd();
        try {
            const thread = await request<Thread>(this.path(), body);
            if (generation === this.generation) {
                this.setThread(thread);
                if (mode === "question") this.draft.set("");
            }
        } catch (e) {
            if (generation === this.generation)
                this.error.set((e as Error).message);
        } finally {
            if (generation === this.generation) {
                this.pending.set("");
                this.busy.set(false);
                this.working.emit(false);
            }
        }
    }
    async clear() {
        if (
            this.locked ||
            this.busy() ||
            !this.ready() ||
            !confirm(
                "Clear the saved mentor conversation for this quest? Code, hints and XP are unaffected.",
            )
        )
            return;
        this.busy.set(true);
        this.working.emit(true);
        this.error.set("");
        try {
            this.setThread(await request<Thread>(this.path("/clear")));
            this.draft.set("");
        } catch (e) {
            this.error.set((e as Error).message);
        } finally {
            this.busy.set(false);
            this.working.emit(false);
        }
    }
    keydown(event: KeyboardEvent) {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void this.send("question");
        }
    }
    ngOnDestroy() {
        this.generation++;
        clearTimeout(this.scrollTimer);
    }
}
