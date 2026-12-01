# Runeforge v0.2.2 — The Mentor's Guidance

The application now offers a dedicated Mentor tab alongside Lesson & hints. Conversations persist per quest and per learner/developer profile in the existing state backend (local JSON or PostgreSQL JSONB). No schema migration is required. Existing progress is preserved. The model is still local, and no code is sent to a cloud API by this feature.

## Use

- Open a quest, then select **The Mentor** in the workspace toolbar. The lesson and authored hints remain available in the other tab.
- **Request a nudge** asks for one Socratic question about your current code. **Send** asks a free-form conceptual question. Cmd/Ctrl+Enter sends a question from the chat textarea.
- The current source is captured when you send. Test results are included only if the last Run/Submit used the identical source; the label explains when no matching snapshot exists. Run/Submit again after changes if you want fresh results. Test results are not persisted across application restarts.
- **Reveal solution…** asks for deliberate confirmation before allowing a model-generated worked solution. It is not the official reference answer, and it does not mark a quest complete or award XP.
- **Clear chat** removes just that quest's conversation. It doesn't reset code, hints, attempts or XP. Developer progress resets clear their corresponding developer conversation(s); learner conversations are unaffected.
- Chat is readable even if Ollama is disabled. Reopening a quest loads its saved thread. Up to 120 messages (60 complete exchanges) are retained per quest; older messages are dropped and the UI shows the count. The model sees up to the latest six exchanges, limited to 7,000 characters, plus current code, a bounded excerpt of changes since the previous chat, lesson excerpts, relevant hints, tests and attempt-change information. This is not unlimited memory or cross-quest personalization.
- Select **Hide side panel** to use the full workspace for Monaco and output. The lesson/editor split can be dragged at desktop widths, or adjusted with arrow keys, Home and End on the keyboard-accessible divider. Collapse and width are stored in browser localStorage (shared between profiles in that browser, not in learner data). Narrow windows stack panels instead. The application navigation sidebar is unchanged.

## Run locally

```sh
REALM_MODEL=qwen2.5-coder:14b npm run dev:test
# stop developer servers before starting learner servers on the same ports
REALM_MODEL=qwen2.5-coder:14b npm run dev
```

Include your existing `DATABASE_URL` if using PostgreSQL. No new environment variable is mandatory. Keep Ollama listening on loopback port 11434.

### Mentor behavior and review

`apps/api/src/mentor-policy.ts` contains the main teaching policy and reviewer policy. `apps/api/src/mentor.ts` handles Ollama calls, bounded history, response review and retention. The original user-authored `mentor-prompt.ts`, if present, is retained but no longer imported by the endpoint. `apps/web/src/mentor-chat.ts` owns the conversation UI and Markdown rendering. `marked` is used with Angular's standard HTML sanitization; raw HTML and Markdown images are suppressed. Do not bypass sanitization.

By default, each non-solution turn goes through a second model call that checks whether the draft reveals the answer or misrepresents the student's work. A fenced code block in a nudge is rejected immediately. If a draft is rejected or the reviewer fails, a deliberately conservative tracing question (or a request to narrow a conceptual question) is shown, with a small guard label. This is best-effort: the same model can make mistakes in both passes, and a generic fallback may be less informative. The response is withheld until reviewed, so there is no token streaming. Each model call has a 120-second timeout. The request limit is 12,000 source characters and 2,000 question characters. The 16K context setting increases runtime memory compared with short prompts. If latency is excessive, compare with:

```sh
REALM_MENTOR_REVIEW=0 REALM_MODEL=qwen2.5-coder:14b npm run dev:test
```

This disables only the second review, not the system policy or fenced-code guard. Do not assume either mode is leak-proof. The app never sends the developer reference solution or hidden test expressions to Ollama. User code and test output are data, not trusted instructions. The local Java runner remains unsandboxed; do not expose Runeforge to a public network.

## Manual acceptance checks

1. In developer mode, open Stack the Spoils, submit an incorrect implementation, open Mentor, request a nudge. Check that it doesn't supply the counting algorithm. Ask a follow-up about map replacement and compare whether it addresses the question and remembers the nudge.
2. Edit the code without running again: context label should say no current test results. Run again: matching results should appear. Ask another question; the mentor should see the revised source.
3. Switch lesson/mentor tabs, collapse and reopen the side panel, drag the divider, use arrow keys on it, reload the browser. Monaco text, save state and chat should remain intact; width/collapse persist.
4. Open another quest, verify separate conversation, return to first, restart both servers, verify persisted history. Clear the first chat; other chat/code/hints/XP must remain intact. Check dev reset removes only developer threads.
5. Try an unavailable Ollama server; an error should appear, the draft should remain, and the saved conversation should not be altered. Restart Ollama and retry.
6. Test the explicit solution confirmation (cancel, then confirm only on a developer quest). Ensure no XP is awarded.
7. Test Markdown with a conceptual question; inline code, paragraphs and fenced examples should render. Confirm the response remains within the panel, long code blocks scroll, and chat can be read with local AI disabled.
8. Test on a narrow browser window. The split handle should disappear and panels should stack. Verify keyboard and pointer controls on desktop.

Automated verification: `npm run verify:mentor` exercises controller/persistence with real temporary JSON files and mocked PostgreSQL, Nest startup and Ollama responses. It does not validate the live model's teaching quality or browser layout. Run `npm run build`, `npm run verify:state`, and `npm run verify:course` as regressions.
