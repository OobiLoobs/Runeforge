# Runeforge — v0.2 (Editor & experience update)
A local-first RPG Java learning platform. Angular/TypeScript frontend, NestJS backend, Monaco editor, Java 21 runner, optional PostgreSQL and Ollama. No paid API.

## Start on macOS
Install Node.js 22 LTS (22.12 or newer) and JDK 21 if not already installed. Check in Terminal:

```sh
node -v
npm -v
java -version
javac -version
```

If Java is missing and you use Homebrew, `brew install --cask temurin@21` is one option. Use an existing compatible JDK if available. Node installer: https://nodejs.org/ . JDK installer: https://adoptium.net/ .

Unzip the project, open its folder in Terminal (`cd` followed by dragging the folder into Terminal), then:

```sh
npm install
npm run dev
```

Open http://127.0.0.1:4200 . Stop with Ctrl+C. The API listens on 127.0.0.1:3000. Initial npm installation requires internet. No database setup is required for the default file storage mode; `.realm/progress.json` persists locally. Keep that folder to retain progress.

## Optional PostgreSQL
If you already have a Docker-compatible engine (e.g. Colima with Docker CLI), run `docker compose up -d` in the project directory, then start the app using:

```sh
DATABASE_URL=postgresql://realm:realm_local_only@127.0.0.1:5433/realm npm run dev
```

This creates one JSONB state row in PostgreSQL. File-mode progress is separate; no migration implemented yet. The credentials are local-only defaults. Do not expose this database publicly.

## Optional local mentor
Install Ollama from https://ollama.com/ and start it. Pull a coding model, for example `ollama pull qwen2.5-coder:7b` (requires a download). Then launch:

```sh
REALM_MODEL=qwen2.5-coder:7b npm run dev
```

Without a model, authored hints work. If the model fails, the backend falls back to a hint. AI feedback can be wrong or reveal too much despite instructions. Model selection, evaluation and fine-tuning are future work. Set both environment variables on the same command if using both integrations.

## First smoke test
1. Open Overview and inspect the campaign.
2. Continue the first quest. Type a solution, Run, then Submit. A successful submission adds 100 XP only once.
3. Reload and confirm progress/code remain. Try a wrong solution and confirm no extra XP.
4. Try Request hint. Visit Campaign, Adventurer, and Codex.

## Important limitations
- **Trusted local code only.** The runner launches Java on your machine under your own OS account. Timeouts, JVM heap and output limits are not a security sandbox. Code can access files/network or spawn processes. Do not execute untrusted code or expose this app to a network. A real isolated runner is required before sharing or deployment. Tests are educational checks, not tamper-resistant grading.
- JDT LS integration is experimental and optional. Completion, hover, diagnostics and completion-provided import edits require installing the language server; advanced refactoring, import organization and debugging are not implemented. If unavailable, Monaco and compiler output still work.
- Four starter quests are provided. The HashMap and merchant tasks are based on the existing course; the first two are provisional adaptations. Later chapter descriptions are a proposed roadmap. Existing course progress is not imported automatically. All released quests are accessible for review; prerequisite enforcement is future work.
- Autosave is debounced; allow the Saved locally indicator before closing. No accounts or multi-device sync, no full attempt history, no installation package.
- Dependencies could not be downloaded in the authoring environment, so Angular/Nest integration and macOS startup are not verified here. TypeScript syntax and standalone runner/language bridge type checks passed; full builds and actual JDT LS integration remain unverified (see docs/verification.md). Run `npm run build` after installing dependencies to check compilation.

## Project layout
`apps/web` — Angular components/template/styles; `apps/api` — NestJS endpoints, persistence, mentor and runner; `courses/java.json` — editable content/test definitions; `compose.yaml` — optional database; `docs` — architecture and roadmap.

## Development
Run `npm run build` to check both applications. API source changes require restarting `npm run dev` in this release. Angular dev server reloads frontend changes. Initialize your own repository with `git init`, `git add .`, `git commit -m 'Initial Forgotten Realm foundation'` after verifying the app. Do not commit `.realm/`, secrets or node_modules.

## Upgrade from v0.1 (preserve your progress)
Stop the old app with Ctrl+C. Extract v0.2 into a **separate folder**. In Finder press Cmd+Shift+. to reveal hidden folders, then copy the old `.realm` folder into the new project root. Keep the old directory as a backup. Alternatively, from the new project root run `cp -R /absolute/path/to/old/forgotten-realm/.realm .` if the old folder exists. Do not copy node_modules or dist. PostgreSQL users should retain the same database URL and existing database; do not replace it with an empty database. Quest IDs, XP, progress schema and test definitions are unchanged. Run `npm install`, `npm run build`, then `npm run dev` in the new folder.

## Enable Java intelligence (optional)
1. Download a compatible milestone archive (.tar.gz) from https://download.eclipse.org/jdtls/milestones/ (official project: https://github.com/eclipse-jdtls/eclipse.jdt.ls). Check the chosen release's Java runtime requirement; Java 21 or newer is required by modern releases. If needed set JDTLS_JAVA to the absolute path of the appropriate Java executable. The quest runner uses java/javac on PATH independently.
2. From the project directory run `npm run setup:java -- /absolute/path/to/jdt-language-server.tar.gz` (drag the archive into Terminal to enter the path). The helper extracts it to `.tools/jdtls`. Alternatively set JDTLS_HOME to an already extracted installation.
3. Restart the app. Open a quest and allow the server to initialize. The editor status shows setup needed, warming up, connected or a setup error. The first request can take up to a minute. Test completion by typing `inventory.` in the HashMap quest, hover a known method, then deliberately remove a semicolon to inspect diagnostics. Cmd+Space (if OS does not intercept it) or Ctrl+Space can request suggestions. Cmd+Enter runs, Cmd+Shift+Enter submits (Ctrl on Windows/Linux).
4. If initialization fails, check `curl http://127.0.0.1:3000/api/java/status` in another terminal and share the result. Restart the API after correcting paths or Java version. The initial integration assumes a single local browser/editor session, not simultaneous users. It is not yet end-to-end tested. Compiler feedback remains available if it fails.

## v0.2 verification checklist
- Open each quest, edit, navigate forward/back, and confirm saved code and starter code load without Reset. Navigate away and return. Revisit a completed quest and confirm no duplicate XP.
- Click a dashboard chapter, brand, and player dropdown; check navigation. Read/scroll lesson while editor remains visible on desktop.
- Submit an incorrect solution (no award), then a correct solution (rune animation, XP, optional level-up); dismiss or advance. Re-submit a completed quest (no new reward). Test reduced-motion preference.
- Test semantic completion, hover and diagnostics after JDT LS setup. Restart without JDT LS and verify basic editing and Run/Submit still work.
