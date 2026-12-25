# Cloud prompt: roadmap item 7, downloads

The instructions for the cloud session that builds this item (stage 1), from the engineer.

Build roadmap item 7, "Downloads", from `docs/superpowers/roadmap.md`. You are stage 1, the cloud session.

The design is on the pushed branch `docs/downloads-design`, not in `dev`. Before you read anything else: fetch it, start `feat/downloads` from it, and merge `origin/dev` in. That branch also carries item 6's design and prompt; they are not yours to build.

Read first: `AGENTS.md`, `docs/superpowers/roadmap.md` (the two stages, the rules for parallel work, and item 7), `docs/superpowers/specs/2026-12-24-new-direction-design.md`, `docs/superpowers/specs/2026-12-24-book-contract-design.md`, and the item's design doc, `docs/superpowers/specs/2026-12-25-downloads-design.md`. Where the direction design or the roadmap differ from `AGENTS.md`, they win.

The design is done: do not brainstorm it again. Follow the superpowers flow from there: write the plan, build test first, review, verify. The engineer is not at the keyboard for questions: where the design leaves something to the builder, make the call, mark it "(my call)" in the plan, and list those calls in the handoff file. If the design cannot be built as written, stop and say so in the handoff file.

Carry out the plan with superpowers `subagent-driven-development`: a fresh subagent per task, with a review after each. If subagents are not available, use `executing-plans` inline and say so in the handoff file.

Check the current docs of PDFKit and `@napi-rs/canvas` before you write against them. As the first task, prove on one page that both read the fixed-weight font files the design names; if one cannot, use the fallback in the design's section 12. Never type or correct Bible verse words from memory, in code or in a test: they come from the lookup.

Stay inside what item 7 owns: `packages/story-engine/export/`, and the item's own lines in `packages/story-engine/package.json` and `packages/story-engine/AGENTS.md`, with the lock file changed only by `npm install`. Do not build a screen, a route, or a server action. Do not change the contract, the store, the storage interface, the sample book, or the tables, and add no migration. Item 6 (The making job) may be built at the same time in another session: do not touch `packages/story-engine/stages/`, `packages/story-engine/store/`, or `apps/creator/`.

You can look at what you made: turn pages of the PDF into pictures and check the layout, the shortest and longest text, and the title at the top and the bottom. Say in the handoff file what you looked at. Judging it on paper is the terminal session's.

When the checks are green, write the handoff file, `docs/superpowers/plans/2026-12-25-downloads-handoff.md`, push the branch, and stop. Do not open a PR and do not merge: a terminal session finishes the item.
