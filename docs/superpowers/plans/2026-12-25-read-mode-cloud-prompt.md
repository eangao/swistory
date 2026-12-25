# Cloud prompt: roadmap item 4, Read mode

The instructions for the cloud session that builds this item (stage 1), from the engineer.

Build roadmap item 4, "Read mode", from `docs/superpowers/roadmap.md`. You are stage 1, the cloud session.

The design is on the pushed branch `docs/read-mode-design`, not in `dev`. Before you read anything else: fetch it, start `feat/read-mode` from it, and merge `origin/dev` in.

Read first: `AGENTS.md`, `docs/superpowers/roadmap.md` (the two stages, the rules for parallel work, and item 4), `docs/superpowers/specs/2026-12-24-new-direction-design.md`, and the item's design doc, `docs/superpowers/specs/2026-12-25-read-mode-design.md`. Where the direction design or the roadmap differ from `AGENTS.md`, they win.

The design is done: do not brainstorm it again. Follow the superpowers flow from there: write the plan, build test first, review, verify. The engineer is not at the keyboard for questions: where the design leaves something to the builder, make the call, mark it "(my call)" in the plan, and list those calls in the handoff file. If the design cannot be built as written, stop and say so in the handoff file.

Carry out the plan with superpowers `subagent-driven-development`: a fresh subagent per task, with a review after each. If subagents are not available, use `executing-plans` inline and say so in the handoff file.

Item 3 (sign in and the creator shell) is being built at the same time in another session. Stay inside what item 4 owns: `packages/ui/read-mode/`, one dependency line in `packages/ui/package.json` (the lock file changes with it), and its own lines in `packages/ui/AGENTS.md`. Do not touch `apps/creator` or `packages/ui/components`. Use the sample book only, no real provider.

When the checks are green, write the handoff file, `docs/superpowers/plans/2026-12-25-read-mode-handoff.md`, push the branch, and stop. Do not open a PR and do not merge: a terminal session finishes the item.
