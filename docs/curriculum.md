# Java: The Forgotten Realm — independent content releases

## Objective

Provide a complete beginner-to-intermediate Java learning campaign suitable for general Java fundamentals and preparation for a Spring Boot course. This is a proposed learning sequence, not an official WGU syllabus or a verified mapping to its assessments. The existing chat course can be incorporated by transferring its actual lesson content, preserving the user's problem-first, progressively more helpful tutoring style. New lessons in pack 001 are original adaptations, not an exact transcription of that chat.

## Current release

16 playable quests, 63 test assertions. Base IDs 01–04 unchanged. Pack 001 IDs 05–16 includes conditional logic, loops/arrays, string equality, class instances, constructors, encapsulation, composition, overloads, inheritance, overriding/polymorphism, interfaces and exceptions. Chapter 6 is still unreleased. The original chapter labels remain unchanged.

## Proposed remaining curriculum (content releases, not app milestones)

| Pack | Focus                                  | Planned exercises                                                                                                                                                                                                                 |
| ---- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 002  | Fundamentals reinforcement             | primitives and casting; integer division and modulo; scope; indexed loops; nested loops; String indexing/substrings; arrays and copying; method decomposition                                                                     |
| 003  | Collections & generics                 | list mutation and iteration; Map iteration; sets and uniqueness; sorting and comparators; generic classes and methods; equals/hashCode; immutable vs mutable collections                                                          |
| 004  | Object-oriented mastery                | constructor overloading; access modifiers; static and final; abstract classes; interfaces with multiple implementations; enums; records; design by composition; dependency injection principles                                   |
| 005  | Robust Java                            | checked vs unchecked exceptions; throwing/propagating; custom exceptions; null handling; input validation; debugging; unit testing concepts; time/space complexity                                                                |
| 006  | Functional Java and data               | lambdas; functional interfaces; stream pipelines; map/filter/reduce; Optional; dates and formatting; text/file I/O (requires constrained runner)                                                                                  |
| 007  | Dungeon capstone & backend preparation | integrated domain model, service/repository boundaries, testable business logic, package structure and multi-file project (requires editor/runner upgrade); build tools, HTTP and JSON; Spring Boot preparation as a later course |

The sequence is provisional; actual additions should be checked against the original chat's ordering and the learner's current Java knowledge. Existing quest IDs, chapter IDs, XP rewards, and progress are never repurposed. Later packs can add supplementary quests into existing chapters (IDs are independent of display order); do not move already-released material without considering navigation. Because campaign completion is a ratio of released quests, it can decrease when more material is added; earned XP, level and previously completed quest IDs remain intact.

## Content standard

Every quest must include a narrative hook, an explicit learning objective, an explanation of _why_ the construct is useful, 2–4 conceptual sections with examples unrelated to the final solution, reflection or code tracing, precise assignment and input contract, compilable unsolved starter, sample Run behavior, edge cases, progressively revealing authored hints, and a tested reference solution in the separate author file. Avoid relying on unfamiliar syntax in explanations. Use deterministic tests, not AI grading. Use more than one exercise for difficult concepts. Future content authoring can include multiple question types once the app supports them; today reflection questions are read-only and quests are Java method/class assignments in Main.java.

## Release workflow

1. Author a numbered directory under `courses/packs/` with `course.json` and `references.json`. Match the structure of pack 001. Use unused numeric string IDs; chapter IDs must already exist or be declared in that pack. A chapter is declared only once. Add at least one test, unique test names, positive integer XP, and valid source/lesson strings. References map quest ID to complete Main.java source.
2. Keep base and prior pack content under version control. Do not edit released XP, IDs, method signatures, or tests incompatibly. If a correction changes contract significantly, publish a new quest; keep the old one for progress compatibility.
3. Run `npm run verify:course`. This exercises real compile/Run/Submit operations and checks that starters are unsolved. Inspect explanatory quality manually. Test new lessons with `npm run dev:test` using reference code, without exposing solutions in the learner UI.
4. Publish only the new course pack directory if no application changes are required. The user copies it to the active `courses/packs` directory and restarts. Back up progress first. No `npm install` or database migration is needed for pure content updates.
5. Review student feedback, revise explanations without changing contracts, and release the next pack. Development of v0.3 mentor and gameplay can proceed on a separate track. For exact transfer from the earlier conversation, export/copy actual lessons and align them with the course outline; avoid inventing previously completed material.
