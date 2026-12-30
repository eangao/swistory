# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Real pictures (roadmap item 11): each character, every page, and the cover can now be drawn by a real model from the characters' own pictures, and every picture is checked before a grown-up sees it. In Settings a grown-up chooses how Jesus is shown: with a kind face, without his face, or not drawn, and Create says which on every Bible story. It still runs on the mocks until the engineer switches the real pictures on.
- Real words (roadmap item 10): the story plan, the story, a page's new words, the check against the Bible passage, the safety check on typed words, and the idea helpers can now be written by a real model. Every Bible reference is looked up before it is used. In Settings a grown-up can name their church, and their stories follow it. It still runs on the mocks until the engineer switches the real words on.
- Review, Cover, and Characters (roadmap item 9): a grown-up watches their story book being made, checks every page and the cover, and changes what is wrong: the words by hand or rewritten, a new picture, the title and where it sits, or how a character looks. A Bible story shows what was added to the passage, beside the passage's own words. Once everything is approved the book opens to read, and can be saved as one PDF or picture by picture. A book can be stopped, carried on, and deleted. It runs on the mocks until the real providers come.
- Create and the story plan (roadmap item 8): a grown-up types an idea, or gets help with one, and it becomes a story plan they can change, with a Bible passage that was really looked up or the value it teaches. They choose who it is for, how long it is, and the picture style, and start the book from a button that names its cost. A draft saves itself, waits in My books, and can be deleted there. It runs on the mocks until the real providers come.
- Downloads (roadmap item 7): an approved story book becomes one PDF for A4 paper, with its cover, every page, and the end page, and the cover (with or without its title) and each page's picture can be saved one at a time. No screen has the buttons yet.
- The making job (roadmap item 6): a story book is made in the background, part by part, with progress that can be read at any moment. One bad picture does not lose the good ones, a book can be cancelled and carried on, and a book whose worker stopped is picked up again by itself. It runs on the mocks until the real providers come, and no screen uses it yet.
- The Bible lookup (roadmap item 5): a written reference such as Luke 15:3-7 gives its exact words from the World English Bible or the King James Version, both kept in the repo, and a made-up reference is refused with the reason. No screen uses it yet.
- Read mode (roadmap item 4): a story book reads from its cover to the end like a paper book, on a tablet or a phone, with a page turn, a picture that moves gently and answers a tap, Read to me with each word lit as it is spoken, and Talk about it at the end. The sample book and My books now open in it.
- Sign in and the creator shell (roadmap item 3): sign in by email code or Google, consent to the terms and the privacy notice, the header with both balances and the four steps, My books, Settings with a way to delete the account (also open to somebody who does not accept new terms), the landing page, the sample book to read, and first drafts of the terms and the privacy notice. The product is now named swiStories, at swistories.com.
- The book contract (roadmap item 2): the book's shape, the tables for all of Release 1, the provider boundary with a mock for each capability, the file store and the book store, and a sample book with placeholder pictures and a real read-aloud narration timed word by word.
- The design for the book contract, the tables, the provider boundary, and the sample book (roadmap item 2). Every item's design is now written in a terminal session with the engineer before a cloud session builds it.
- The foundation for the new direction: the repo now runs on Supabase Auth, Trigger.dev, shadcn, Resend, Vitest, and real ESLint, with the old vendors and stubs removed, the mock's colours and fonts as the theme, and a placeholder page on the creator app.
- The roadmap now builds every item in two stages: a cloud session builds it, then a terminal session finishes it and opens the pull request.
- The new direction for swiStories (story books for children, in a creator app and a reading site), the source mock, and the roadmap that cloud sessions build from.
- Shared Claude Code setup: superpowers, UI UX Pro Max, permission rules, and a CI check on every pull request, for both terminal and cloud sessions.

### Changed

- `main` is now the only long-lived branch and what is live: every change is made on its own branch, and every branch but `main` runs on the dev services.
