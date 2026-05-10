# @swistory/content-review — Phase 3 placeholder

Content approval pipeline for routing stories to `kids.swistory.com`. Reserved for Phase 3.

When built, this package will own:
- Multi-stage review queue (AI rating + human moderation)
- The `kids_approved` flip on `stories` (Phase 1 always writes `false`)
- Appeal flow for declined stories
- Audit log of moderation actions

No code until Phase 3 launch is authorized. The `stories.kids_approved boolean` column lands in the Phase 1 schema so the column exists when this package starts writing — but the package itself does not ship in Phase 1.
