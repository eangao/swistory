# Cloud prompt: roadmap item 6, the making job

The instructions for the cloud session that builds this item (stage 1), from the engineer.

Build roadmap item 6, "The making job", from `docs/superpowers/roadmap.md`. You are stage 1, the cloud session.

The design is on the pushed branch `docs/making-job-design`, not in `dev`. Before you read anything else: fetch it, start `feat/making-job` from it, and merge `origin/dev` in.

Read first: `AGENTS.md`, `docs/superpowers/roadmap.md` (the two stages, the rules for parallel work, and item 6), `docs/superpowers/specs/2026-12-24-new-direction-design.md`, `docs/superpowers/specs/2026-12-24-book-contract-design.md`, and the item's design doc, `docs/superpowers/specs/2026-12-25-making-job-design.md`. Where the direction design or the roadmap differ from `AGENTS.md`, they win.

The design is done: do not brainstorm it again. Follow the superpowers flow from there: write the plan, build test first, review, verify. The engineer is not at the keyboard for questions: where the design leaves something to the builder, make the call, mark it "(my call)" in the plan, and list those calls in the handoff file. If the design cannot be built as written, stop and say so in the handoff file.

Carry out the plan with superpowers `subagent-driven-development`: a fresh subagent per task, with a review after each. If subagents are not available, use `executing-plans` inline and say so in the handoff file.

Use mock providers only. Check Trigger.dev's current docs before you write a task, a trigger call, or the sweeper's reading of a run's status. You have no Trigger.dev login: everything in `packages/story-engine/stages/` is tested without it, and what only a live worker can show goes in the handoff file for the terminal session.

Stay inside what item 6 owns, as section 4 of the design widens it: `packages/story-engine/stages/`, one new file in `packages/story-engine/store/` with its export line, `apps/creator/src/trigger/`, `apps/creator/trigger.config.ts`, `apps/creator/src/server/making.ts`, the one env value with its line in `.env.example`, the try-out script with its line in the root `package.json`, and the item's own lines in the context files. Do not build a screen, a route, or a server action. Do not change the contract, the mocks, or the tables, and add no migration. Item 7 (Downloads) may be built at the same time in another session: do not touch `packages/story-engine/export/`.

When the checks are green, write the handoff file, `docs/superpowers/plans/2026-12-25-making-job-handoff.md`, push the branch, and stop. Do not open a PR and do not merge: a terminal session finishes the item.
