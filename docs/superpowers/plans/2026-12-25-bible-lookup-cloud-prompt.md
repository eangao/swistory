# Cloud prompt: roadmap item 5, the Bible lookup

The instructions for the cloud session that builds this item (stage 1), from the engineer.

Build roadmap item 5, "The Bible lookup", from `docs/superpowers/roadmap.md`. You are stage 1, the cloud session.

The design is on the pushed branch `docs/bible-lookup-design`, not in `dev`. Before you read anything else: fetch it, start `feat/bible-lookup` from it, and merge `origin/dev` in.

Read first: `AGENTS.md`, `docs/superpowers/roadmap.md` (the two stages, the rules for parallel work, and item 5), `docs/superpowers/specs/2026-12-24-new-direction-design.md`, and the item's design doc, `docs/superpowers/specs/2026-12-25-bible-lookup-design.md`. Where the direction design or the roadmap differ from `AGENTS.md`, they win.

The design is done: do not brainstorm it again. Follow the superpowers flow from there: write the plan, build test first, review, verify. The engineer is not at the keyboard for questions: where the design leaves something to the builder, make the call, mark it "(my call)" in the plan, and list those calls in the handoff file. If the design cannot be built as written, stop and say so in the handoff file.

Carry out the plan with superpowers `subagent-driven-development`: a fresh subagent per task, with a review after each. If subagents are not available, use `executing-plans` inline and say so in the handoff file.

The two source Bibles are already in the branch, in `packages/story-engine/bible/source/`. Use those files only: do not download a Bible, and never type or correct verse text from memory, in the data or in a test. The hand-written verses in the tests are copied from the source files and read against them.

Items 3 (sign in and the creator shell) and 4 (Read mode) are being built at the same time in other sessions. Stay inside what item 5 owns: `packages/story-engine/bible/`, and its own lines in `packages/story-engine/AGENTS.md`. Do not touch `apps/creator`, `packages/ui`, the contract, or any `package.json`. The messages for creators in section 9 of the design belong to other items: do not build them.

When the checks are green, write the handoff file, `docs/superpowers/plans/2026-12-25-bible-lookup-handoff.md`, push the branch, and stop. Do not open a PR and do not merge: a terminal session finishes the item.
