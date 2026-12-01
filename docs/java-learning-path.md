# The Forgotten Realm — learning path 1.0

Application compatibility: Runeforge v0.2.1. This is a curriculum release, not an app-version bump. Keep the existing application source, local settings, Git history and progress.

## Study order and expectations

Start at the first incomplete quest in Campaign. Revisit completed lessons when you want a refresher, but do not reset genuine progress. The order in the Campaign page is intentional, not the numerical quest ID; IDs are permanent persistence keys. Three original quests (05–07) moved into Chapter I; all 16 original tasks, tests, IDs, starter code, hint lists and XP are unchanged. Completed quests and XP remain; campaign percentage and chapter breakdown are recalculated. All new quests award 100 XP. The application currently does not enforce prerequisites or distinguish external project progress. Reference solutions are stored for developer mode; avoid reading reference files or the course-data diff if you want a spoiler-free experience. Ask a local AI tutor for a nudge after trying, not before.

| Chapter                     | Quests | Main learning goal                                                                                                                  |
| --------------------------- | -----: | ----------------------------------------------------------------------------------------------------------------------------------- |
| I — Fundamentals            |     16 | Program lifecycle, methods, types, expressions, Math, Scanner, console output, branching, loops, arrays, strings and random numbers |
| II — Adventurer's Inventory |      6 | Lists, maps, sets, sorting, queues, inventory rules                                                                                 |
| III — Adventurers           |      9 | Classes, references, constructors, encapsulation, composition, static members, generics and wrappers                                |
| IV — Combat                 |      5 | Inheritance, overriding, abstract classes, enums, equality and records                                                              |
| V — Merchant's Guild        |      4 | Interfaces, validation, exceptions and unit testing                                                                                 |
| VI — Dungeon                |      6 | Lambdas, streams, Optional, file I/O, integrated supply trial and dependency injection                                              |
| VII — Architect's Guild     |      3 | HTTP, domain invariants and view models, followed by the separate Spring expedition                                                 |

## D286 readiness map

The public WGU Java Fundamentals syllabus outlines introductory program structure, variables and expressions, branches, loops, arrays, methods, classes and inheritance. The first five chapters cover these with additional collection and error-handling practice. Use WGU's official materials and current course assessment instructions for exact requirements.

- Program structure, naming, packages and API documentation: The Apprentice's First Program, The First Spark, The Surveyor's Measure. Run the standalone main example in an IDE; the Runeforge harness supplies main for most exercises.
- Types, conversion, input, formatting: The Coin Changer, The Scribe's Ledger, The Quartermaster's Console, The Moon Clock, The Empty Slot, The Dice of Fate.
- Branches and control flow: The Gatekeeper, The Elemental Dial, The Endless Stair, The Lantern Watch, The Inscription.
- Arrays and debugging: The Broken Compass, The Cartographer's Grid, The Lantern Watch. Practice declaring, initializing and modifying indexed arrays separately in an IDE; the runner uses method arguments.
- Methods and testing: The First Spark, The Smith's Orders, The Guild's Assurance, The Traveling Merchant. Explain method signatures and scope without looking at notes.
- Classes and objects: The Adventurer Awakens, Names of the Guild, The Vitality Ward, The Shared Lantern, The Guild Counter, The Shared Relic, The Empty Slot.
- Inheritance, Object and abstraction: The Guardian's Oath, The Trial of Forms, The Shape of Magic, The Twin Artifacts, The Merchant's Contract. Sketch UML for class relationships on paper or in an IDE: class name, fields, methods, inheritance arrows. UML and documentation are taught conceptually rather than automatically graded.

Before taking the real assessment, use WGU's own practice assessment and labs, including writing complete console programs with Scanner(System.in), matching exact output formats and exercises that require particular syntax. This app runner cannot provide interactive stdin or grade every implementation-style requirement; it checks output/behavior with finite test cases. Review any gaps in the course's current rubric or textbook rather than assuming the path exactly predicts an exam. There are no leaked exam questions or copied assessments here.

## How to use each quest

1. Read the narrative and mental model. Work through the worked examples mentally before reading the reasoning check.
2. Make a small trace or sketch, especially for arrays, loops, references and objects.
3. Restate the assignment contract in your own words: inputs, result, mutation policy, edge cases.
4. Implement independently. Run to inspect output; Submit to evaluate the named test cases. If a test fails, isolate the cause instead of guessing changes.
5. Reveal one authored hint at a time. Use the local AI mentor for a specific nudge after a genuine attempt; it may occasionally be incorrect or reveal too much.
6. Revisit the Codex. At the end of a chapter, explain a few concepts from memory and solve a fresh example without relying on starter code.

## D287: the next campaign

After D286, finish Chapters VI–VII, then open [The Architect's Guild expedition](architects-guild.md). The starter is `expeditions/architects-guild`. Use a real Java IDE and Maven; no Spring dependencies are installed into the Runeforge runner. The expedition builds an original supply-ledger application with MVC, Thymeleaf, JPA/H2, forms, validation, transactions and testing. Work through its nine milestones and track them manually. Compare its structure with the real WGU D287 starter and use WGU's provided requirements and version. Do not submit the practice project as a WGU assignment.

## Verification

The Java 21 runner passed 49/49 reference solutions, 170 assertions, 49 example runs, and every starter compiled without passing all its own tests. Existing contract fields were compared against the v0.2.1 release. The state verification passed with temporary file profiles and mocked PostgreSQL. Spring dependencies, browser rendering, live PostgreSQL and Ollama were not tested here. The lesson prose and examples are original rewrites based on the prior course's approach, not an exact transcript. Code snippets in teaching sections illustrate concepts and may need a containing method, class, or imports if copied into an IDE; only the actual quest starters, references and harnesses were compiled. The style and pedagogical quality require learner feedback, not just automated tests.

Official public course outlines:

- https://academyproduct.s3.us-east-2.amazonaws.com/JavaFund_D286A/PDF/JavaFundamentals_syllabus.pdf
- https://academyproduct.s3.us-east-2.amazonaws.com/JavaFW_D287A/PDF/JavaFrameworks_syllabus.pdf
