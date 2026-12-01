# Runeforge v0.2.2 — The Mentor’s Guidance

Current release: see [the v0.2.2 mentor and workspace guide](docs/mentor-v0.2.2.md). The instructions below document the earlier v0.2.1 baseline; the former one-shot mentor button is replaced by the Mentor tab.

# Runeforge v0.2.1 — Developer & learning update

A local-first Java learning platform. Angular, TypeScript, NestJS, Monaco, JDK 21, optional PostgreSQL and Ollama. The Twilight Grove palette, Core Rune and approved fonts remain unchanged.

## Upgrade from v0.2 (macOS)

1. Stop the old server (Ctrl+C) and keep the entire old project as a backup.
2. Extract this release in a new directory. Copy the old `.realm` folder into the new root to preserve learner progress. If Java intelligence is already installed, copy `.tools/jdtls` (or keep using the same JDTLS_HOME). Finder's Cmd+Shift+. shows hidden files. Do not copy `node_modules` or `dist`.
3. In the new project root, run `npm install`, then `npm run build`, then `npm run dev`.
4. Open http://127.0.0.1:4200 and verify your XP, completed quests, saved code, and Java tools status. Four original quest IDs, XP values, starter code and tests are unchanged. Twelve new quests are included, so the denominator of campaign completion increases from 4 to 16. Existing XP and completed quests do not change.

Prerequisites: Node.js 22.12+ (22 LTS recommended), npm, JDK 21 (`java -version` and `javac -version`). Both servers bind to loopback, frontend port 4200 and API port 3000. Stop with Ctrl+C. Initial npm dependencies and JDT LS/model downloads require internet. No paid APIs are needed.

## Learner versus developer

Run only one server pair at a time; stop it before switching profiles. Use a single browser tab; multiple sessions writing the same profile are not supported. Restart and refresh the browser when switching.

```sh
npm run dev       # default learner profile
npm run dev:test  # independent developer profile (macOS/Linux)
```

File storage: learner `.realm/progress.json`, developer `.realm/developer-progress.json`. Existing file-mode progress remains the learner's record. PostgreSQL uses `realm_state` row 1 for learner and row 2 for developer. The profile is selected server-side at startup, not by a browser toggle; developer endpoints reject learner requests. This is local separation, not authentication or a production security boundary. The developer banner and sidebar button identify test mode.

Developer Tools: mark target complete, preview completion/level-up without awarding XP, award XP through test completions until the next threshold (if reachable), load reference solution, seed half the released quests, reset one quest, reset all developer data. Target is the active quest in the workspace, otherwise the next incomplete quest. Resets require confirmation. Reference solutions are shipped as separate local author files and are not returned by learner endpoints; don't read them if you want to solve quests yourself. All released quests are already accessible in both modes, so no unlock toggle is needed. Progress uses completed quest IDs, not a freely editable XP balance.

## Optional local AI mentor (recommend enabling before switching storage)

Install Ollama from https://ollama.com/download and launch it. In a terminal:

```sh
ollama pull qwen2.5-coder:7b
ollama list
```

Then stop Runeforge and start it in the desired mode:

```sh
REALM_MODEL=qwen2.5-coder:7b npm run dev
# Or for testing:
REALM_MODEL=qwen2.5-coder:7b npm run dev:test
```

The configured model enables a separate `Ask local AI mentor` button. Authored hints are independent of the model: they accumulate and persist with the quest, and the button disables at the end. AI failure is reported without consuming a hint. The current mentor is context-prompted with the quest, lesson sections, code, test output and revealed hints, not fine-tuned. Models may hallucinate or disclose too much; test with developer submissions before relying on the feedback. Ollama runs locally on port 11434; model weights and inference use disk/RAM and power. No OpenAI API key or billing is involved.

## Optional PostgreSQL and one-time file migration

The default local file backend is sufficient for studying. PostgreSQL is an optional next step, not a requirement for AI. If using a Docker-compatible engine (e.g. Colima with Docker CLI and Compose plugin), start it, then run from the project root:

```sh
docker compose up -d postgres
docker compose ps
```

The compose configuration exposes PostgreSQL on loopback port 5433 and uses a named volume. Back up the `.realm` folder before importing. Start the learner once with explicit import enabled:

```sh
DATABASE_URL=postgresql://realm:realm_local_only@127.0.0.1:5433/realm REALM_IMPORT_FILE=1 npm run dev
```

The API creates the table if necessary and imports `.realm/progress.json` only when learner row 1 does not exist. It never replaces a pre-existing row. If a database row already exists, the database record is authoritative; the flag does not merge or overwrite it. If no file exists, the new profile remains empty. Verify learner XP and code in Overview, then stop and restart without the import flag:

```sh
DATABASE_URL=postgresql://realm:realm_local_only@127.0.0.1:5433/realm REALM_MODEL=qwen2.5-coder:7b npm run dev
```

For developer mode, use the same database URL with `npm run dev:test`; its row is independent. If you want to migrate existing developer file-mode progress, include `REALM_IMPORT_FILE=1` on the first developer launch too. File and database modes do not automatically synchronize. Do not switch back and forth expecting both to update. Keep the original files as backups. A native PostgreSQL installation is also supported by supplying its own connection URL. Default credentials are only for this local setup. Never use `docker compose down -v` unless you intend to delete the database volume. Use `docker compose stop` to stop it without deleting data.

## Java language intelligence

Already installed in v0.2? Copy `.tools/jdtls` or reuse JDTLS_HOME. Otherwise download a compatible milestone archive from https://download.eclipse.org/jdtls/milestones/ and run:

```sh
npm run setup:java -- /absolute/path/to/jdt-language-server.tar.gz
```

Check the selected release's Java version requirement; JDK 21 is recommended. Restart the app. For issues check `curl http://127.0.0.1:3000/api/java/status`. Monaco now uses fixed overflow widgets, a below-preferred hover and unclipped panel overflow. Verify hover near the top/edges at different window sizes. Cmd+Enter runs, Cmd+Shift+Enter submits, Ctrl+Space opens completions. The language server still assumes a single active editor session.

## Codex and hints

Codex searches completed-quest titles, concepts, explanations, code examples and reflection text. All case-insensitive search terms must appear somewhere in the entry. Matches expand on query changes; you can collapse them or expand/collapse all. Empty states distinguish no completed quests from no matches. Hints are stored as counts per quest, survive navigation/restarts, and do not replace previous hints. There is no backward hint migration because v0.2 did not persist hint counts.

## Curriculum updates

The original `courses/java.json` stays in place. `courses/packs/<numbered-name>/course.json` adds lessons and optional new chapters. Separate `references.json` holds developer-only solutions. The backend loads and validates all packs on startup, rejects duplicate IDs and invalid structures, and sorts by chapter then original pack order. Restart to publish a content update. Existing IDs and XP are permanent. Never delete or reuse a shipped ID; new material should use new IDs. Keep backups. Removing a pack hides its quests and earned XP from the dashboard until restored, so treat released content as append-only.

This release includes pack 001 (12 new quests, IDs 05–16). The original four and the new twelve total 16 playable quests. It is not yet a complete Java course; it gives a meaningful next learning path from fundamentals and collections into OOP and exceptions. See `docs/curriculum.md` for the proposed full sequence and content release process.

```sh
npm run verify:course
```

This command validates course data, runs all reference solutions against the real Java runner, checks Run examples, and ensures starter code compiles but does not already solve the assignment. It does not print reference solutions on success. Do not run it if you prefer to avoid test labels and answers in failure output.

## Acceptance checklist

- Learner: launch v0.2.1, confirm existing XP, code and completion IDs; confirm no developer sidebar. Reveal all hints in a quest, navigate away/reload, verify list and disabled state persist. Check AI button behavior with and without Ollama.
- Editor: hover a method at line 1 near the top, scroll, hover near viewport edges, try a long documentation tooltip. Check autocomplete and diagnostics; Run and Submit still work.
- Codex: complete/seed entries in developer mode; search for a term only in a lesson example; check matching count, no-results, case-insensitive multiword search, expand/collapse, and revisit.
- Developer: launch `npm run dev:test`, confirm DEV PROFILE and separate progress; preview reward, simulate completion, level-up, load reference and submit, seed and reset. Reload after actions. Return to learner mode and confirm learner state did not change. Note previews must not change XP.
- PostgreSQL: after optional import, verify XP and code, restart, verify persistence; separately seed/reset developer and confirm learner row remains unchanged.
- AI: pull model, launch with REALM_MODEL, request directional feedback on a deliberately incorrect developer submission. Stop Ollama and check that failure is shown without consuming authored hints.

## Limitations

This is a development release. Full Angular/NestJS dependency-backed build, browser layout, live PostgreSQL/Ollama, and macOS verification were not possible in the authoring environment because npm registry DNS resolution failed. Java course tests were run with JDK 21. Java execution is trusted-local only, not a sandbox: programs execute under your OS user and may access files/network. Do not run untrusted code or expose the app publicly. Account authentication, advanced AI mentor history/reviews, actual prerequisite locks, Feats, Trials, Training Grounds, multi-file projects, and the full Java/Spring curriculum are future work. No paid service required for this release.

Additional developer check: `npm run verify:state` exercises controller state logic in temporary files with Nest startup and PostgreSQL mocked. It does not touch your learner or developer data. It is not a substitute for live integration tests.
