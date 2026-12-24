# Kids Story Book App: project docs

Working name: **Little Lamp Stories** (placeholder, change it freely).

A web app where a parent, teacher or children's ministry leader describes a story idea and gets an illustrated story book for children. It focuses on two kinds of story: Bible stories and character-building stories with Christian values. The child reads the finished book in an animated Read mode. The book can be downloaded as a PDF, as images, and as a video.

## Files in this folder

| File | What it is | When to read it |
|---|---|---|
| `README.md` | This index | First |
| `PRD.md` | Product requirements: users, story types, features, rules, scope | Before any design or code decision |
| `ARCHITECTURE.md` | Stack, data model, provider interface, generation pipeline, folders, environments | Before writing code |
| `PROMPTS.md` | The LLM and image prompt templates, JSON schemas and the picture style config | When building the generation pipeline |
| `UI-SPEC.md` | Screen-by-screen description and design tokens, matching the HTML mocks | When building the UI |
| `BUILD-PLAN.md` | Phased build order with a "done when" check for each phase | To decide what to build next |
| `CLAUDE.md` | Project instructions for Claude Code | Put at the repo root |
| `KICKOFF-PROMPT.md` | The prompt to paste into a new session to start the prototype | To start the build |
| `mock/index.html` | List of all 19 mock screens with links | Start here for the mocks |
| `mock/01-landing.html` | Mock: Landing page | UI reference |
| `mock/02-sign-in.html` | Mock: Sign in | UI reference |
| `mock/03-my-books.html` | Mock: My books | UI reference |
| `mock/04-create-start.html` | Mock: Create: empty start state | UI reference |
| `mock/05-create-prompt-ready.html` | Mock: Create: story prompt generated | UI reference |
| `mock/06-create-no-match.html` | Mock: Create: idea matches no Bible passage | UI reference |
| `mock/07-generating.html` | Mock: Book being made, with progress | UI reference |
| `mock/08-review.html` | Mock: Review and edit pages | UI reference |
| `mock/09-cover.html` | Mock: Book cover: title, position, download | UI reference |
| `mock/10-characters.html` | Mock: Edit characters | UI reference |
| `mock/11-read-cover.html` | Mock: Read mode: cover | UI reference |
| `mock/12-read-page.html` | Mock: Read mode: a story page | UI reference |
| `mock/13-read-end.html` | Mock: Read mode: the end, with questions | UI reference |
| `mock/14-read-phone.html` | Mock: Read mode on a phone | UI reference |
| `mock/15-share.html` | Mock: Downloads (book, cover, pictures, video) and video progress | UI reference |
| `mock/16-make-video.html` | Mock: Make a story video (confirm and cost) | UI reference |
| `mock/17-video-ready.html` | Mock: Finished video, with thumbnail | UI reference |
| `mock/18-credits.html` | Mock: Credits: picture credits and video credits | UI reference |
| `mock/19-settings.html` | Mock: Settings | UI reference |

The HTML mocks are static. Open `mock/index.html` in a browser; the main buttons link the screens together.

## How to use these

1. Create the repo and copy this folder into `docs/`, with `CLAUDE.md` at the repo root.
2. Start a new Claude Code session and paste the text from `KICKOFF-PROMPT.md`.
3. Build phase by phase from `BUILD-PLAN.md`.

## Things still undecided

These are marked "Open decision" in the docs:

- The final app name.
- The narration voice service (Read mode needs word timings).
- Where video clips are stitched into one file.
- Age bands (3-5, 6-8, 9-12) and page lengths (6, 10, 14) are first guesses.
- Prices and pack sizes for the two kinds of credits, picture credits and video credits (shown as [CREDITS] and [PRICE] in the mocks).
- Whether accounts and credits are part of the first build; the mocks include them, the prototype scope in `PRD.md` leaves them for later.
- The default for pictures of Jesus (a setting in the mocks).
