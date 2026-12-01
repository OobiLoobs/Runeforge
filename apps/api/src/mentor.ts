import { MENTOR_POLICY, REVIEW_POLICY } from "./mentor-policy";

export type MentorMode = "hint" | "question" | "solution";
export type MentorMessage = {
    id: string;
    role: "user" | "assistant";
    content: string;
    mode: MentorMode;
    createdAt: string;
    guarded?: boolean;
};
export type MentorThread = {
    messages: MentorMessage[];
    archivedCount: number;
    lastCode?: string;
    lastAttempts?: number;
};
export type MentorContext = {
    quest: string;
    concept: string;
    task: string;
    lesson: string;
    sections: unknown;
    code: string;
    hints: string[];
    results: string;
    attempts: number;
};
export const emptyThread = (): MentorThread => ({
    messages: [],
    archivedCount: 0,
});
const MAX_MESSAGES = 120;
export function appendTurn(
    thread: MentorThread,
    user: MentorMessage,
    assistant: MentorMessage,
    context: MentorContext,
): MentorThread {
    const all = [...thread.messages, user, assistant];
    const excess = Math.max(0, all.length - MAX_MESSAGES);
    return {
        messages: all.slice(excess),
        archivedCount: thread.archivedCount + excess,
        lastCode: context.code,
        lastAttempts: context.attempts,
    };
}
export function publicThread(thread: MentorThread) {
    return { messages: thread.messages, archivedCount: thread.archivedCount };
}
export function recentHistory(thread: MentorThread) {
    const selected: { role: "user" | "assistant"; content: string }[] = [];
    let budget = 7000;
    // Keep complete exchanges rather than orphaning a reply.
    for (
        let i = thread.messages.length - 2;
        i >= Math.max(0, thread.messages.length - 12);
        i -= 2
    ) {
        const pair = thread.messages.slice(i, i + 2);
        const size = pair.reduce((n, m) => n + m.content.length, 0);
        if (size > budget) break;
        budget -= size;
        selected.unshift(
            ...pair.map((m) => ({ role: m.role, content: m.content })),
        );
    }
    return selected;
}
const safeHint =
    "Choose one failing case (or a small input you can trace). Walk through your current code one operation at a time, writing down the values that change. At which operation does the actual behavior first differ from what the assignment expects?";
const safeQuestion =
    "I could not confidently separate an explanation from the quest solution. Try narrowing your question to one Java concept or asking how it behaves in a different example.";
function changedRegion(previous: string | undefined, current: string) {
    if (previous === undefined || previous === current) return null;
    const a = previous.split("\n"),
        b = current.split("\n");
    let start = 0,
        end = 0;
    while (start < Math.min(a.length, b.length) && a[start] === b[start])
        start++;
    while (
        end < Math.min(a.length, b.length) - start &&
        a[a.length - 1 - end] === b[b.length - 1 - end]
    )
        end++;
    return {
        firstChangedLine: start + 1,
        previous: a
            .slice(start, a.length - end)
            .join("\n")
            .slice(0, 1000),
        current: b
            .slice(start, b.length - end)
            .join("\n")
            .slice(0, 1000),
    };
}
async function chat(
    model: string,
    messages: { role: string; content: string }[],
    review = false,
): Promise<string> {
    const response = await fetch("http://127.0.0.1:11434/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(120000),
        body: JSON.stringify({
            model,
            stream: false,
            messages,
            options: {
                temperature: review ? 0 : 0.2,
                num_predict: review ? 80 : 900,
                num_ctx: 16384,
            },
            ...(review
                ? {
                      format: {
                          type: "object",
                          properties: { safe: { type: "boolean" } },
                          required: ["safe"],
                          additionalProperties: false,
                      },
                  }
                : {}),
        }),
    });
    if (!response.ok)
        throw new Error(`Ollama returned HTTP ${response.status}`);
    const data = (await response.json()) as {
        message?: { content?: unknown };
        done_reason?: string;
    };
    if (
        typeof data.message?.content !== "string" ||
        !data.message.content.trim()
    )
        throw new Error("Empty model response");
    if (data.done_reason === "length")
        throw new Error("Model response reached its token limit");
    return data.message.content.trim();
}
export async function generateMentor(
    model: string,
    thread: MentorThread,
    context: MentorContext,
    mode: MentorMode,
    question: string,
    reviewEnabled = true,
) {
    const fallback = mode === "question" ? safeQuestion : safeHint;
    const contextData = {
        ...context,
        lesson: context.lesson.slice(0, 2500),
        sections: JSON.stringify(context.sections ?? []).slice(0, 4500),
        results: context.results.slice(0, 3000),
        hints: context.hints.join("\n").slice(0, 1800),
        codeChangedSinceLastChat:
            thread.lastCode === undefined
                ? null
                : thread.lastCode !== context.code,
        changedRegionSinceLastChat: changedRegion(
            thread.lastCode,
            context.code,
        ),
        attemptsSinceLastChat:
            thread.lastAttempts === undefined
                ? null
                : Math.max(0, context.attempts - thread.lastAttempts),
    };
    const request = { mode, question, context: contextData };
    const modeInstruction =
        mode === "solution"
            ? "The server has explicitly authorized a worked solution for this turn."
            : mode === "hint"
              ? "This is a hint turn. Ask a question about the existing code; do not prescribe a fix."
              : "This is a conceptual question turn. Teach the concept without solving the quest.";
    const candidate = await chat(model, [
        { role: "system", content: MENTOR_POLICY + "\n" + modeInstruction },
        ...recentHistory(thread),
        { role: "user", content: JSON.stringify(request) },
    ]);
    if (mode === "solution") return { text: candidate, guarded: false };
    // A hint should not need a fenced code block. Concept questions may use unrelated examples.
    if (mode === "hint" && /```|~~~/.test(candidate))
        return { text: fallback, guarded: true };
    if (reviewEnabled) {
        try {
            const verdict = await chat(
                model,
                [
                    { role: "system", content: REVIEW_POLICY },
                    {
                        role: "user",
                        content: JSON.stringify({
                            quest: context.quest,
                            task: context.task,
                            code: context.code,
                            results: context.results.slice(0, 3000),
                            mode,
                            question,
                            candidate,
                        }),
                    },
                ],
                true,
            );
            if (JSON.parse(verdict).safe !== true)
                return { text: fallback, guarded: true };
        } catch {
            return { text: fallback, guarded: true };
        }
    }
    return { text: candidate, guarded: false };
}
