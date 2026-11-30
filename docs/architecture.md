# Architecture and roadmap

Browser Angular signals calculate dashboard state from the API. The frontend calls /api through the development proxy. NestJS owns course content, progress writes, execution and mentor requests. Java compilation uses temporary directories and a generated harness; no shell interpolation of user code. PostgreSQL is optional, with a JSONB row as an interim single-player persistence design. Future relational tables and migrations should preserve data from both modes.

Next milestone: verify local install, test four quests, fix integration issues; then integrate JDT LS over a local language-server bridge and expose Monaco completion/diagnostics. Add isolation using a dedicated runner with network restrictions, bounded resources and no host mounts. Next, improve mentor context/evaluation, add attempt history, structured curriculum imports, prerequisite unlocks, boss fights and achievements. Public release requires auth, threat model, hardened isolation, rate limits, licensing review and deployment planning.

Visual direction: charcoal surfaces, warm brass accents, serif narrative headings, restrained fantasy illustration, clean professional editor. No external artwork or font downloads. XP is derived from completed quest IDs, preventing repeated award. Levels are 250 XP for this prototype. Released curriculum count excludes unreleased chapters.

## v0.2

Brand: Runeforge, Twilight Grove design tokens, Core Rune 2.5, Space Grotesk variable wordmark, Inter variable interface and JetBrains Mono editor. The Java campaign remains The Forgotten Realm. Quest IDs and storage are unchanged.
The editor explicitly owns and disposes a Monaco model per quest, uses generation guards for asynchronous initialization and serializes saves. Java intelligence uses an optional local JDT LS subprocess with JSON-RPC framing over stdio, exposed via three fixed API operations. Each request carries source and quest ID; backend serializes document synchronization and calls. No arbitrary RPC endpoint or external code transmission.

## v0.2.1

Startup profile is server-selected by REALM_PROFILE=developer (default learner). Persistence retains the existing learner JSONB row 1 or progress.json path; developer uses row 2 or developer-progress.json. Explicit REALM_IMPORT_FILE=1 inserts a file state only when that row is absent. No automatic dual-write or overwrite. State updates are serialized and restored in memory if persistence fails. Developer mutation/reference endpoints reject learner profile. This is not authentication. The dev panel uses existing completion-derived XP rules; no independent XP override. Hint counts are optional in progress records for backward compatibility, advanced atomically by a dedicated endpoint. AI mentor requests are independent of hint count.
Course loader validates base plus numbered content directories, rejects duplicate IDs/invalid packs, keeps chapter ordering, and excludes separate reference files in learner mode. `verify:course` validates actual JDK execution. The archive is a case-insensitive all-terms filter over learned entries, no separate search service or vector DB. The hover clipping fix combines Monaco fixedOverflowWidgets and preferred below positioning with visible overflow on the containing panel; test visually on macOS.
