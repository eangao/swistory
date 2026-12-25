# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Sign in and the creator shell (roadmap item 3): sign in by email code or Google, consent to the terms and the privacy notice, the header with both balances and the four steps, My books, Settings with a way to delete the account, the landing page, and the sample book to read.
- The design for sign in and the creator shell (roadmap item 3): sign in by email code or Google, consent to the terms and the privacy notice, the header, My books, Settings with a way to delete the account, the landing page, and first drafts of the terms and the privacy notice.
- The book contract (roadmap item 2): the book's shape, the tables for all of Release 1, the provider boundary with a mock for each capability, the file store and the book store, and a sample book with placeholder pictures and a real read-aloud narration timed word by word.
- The design for the book contract, the tables, the provider boundary, and the sample book (roadmap item 2). Every item's design is now written in a terminal session with the engineer before a cloud session builds it.
- The foundation for the new direction: the repo now runs on Supabase Auth, Trigger.dev, shadcn, Resend, Vitest, and real ESLint, with the old vendors and stubs removed, the mock's colours and fonts as the theme, and a placeholder page on the creator app.
- The roadmap now builds every item in two stages: a cloud session builds it, then a terminal session finishes it and opens the pull request.
- The new direction for swiStory (story books for children, in a creator app and a reading site), the source mock, and the roadmap that cloud sessions build from.
- Shared Claude Code setup: superpowers, UI UX Pro Max, permission rules, and a CI check on every pull request, for both terminal and cloud sessions.
