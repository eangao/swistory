# Product requirements

## 1. Purpose

Let an adult turn a short idea into a finished, illustrated children's story book in a few minutes, and let a child enjoy reading it in the app. The app covers two kinds of story only: Bible stories and character-building stories with Christian values.

## 2. Users

| User | Where | What they do |
|---|---|---|
| Creator (parent, teacher, children's ministry leader) | Create mode | Describes an idea, generates the book, reviews and approves it, downloads it |
| Reader (child, about 3 to 12) | Read mode | Reads or listens to an approved book |

Rules that follow from this:

- A child never types a prompt and never sees a page the adult has not approved.
- Read mode collects no data from the child: no account, no input fields, no tracking of the child.
- Read mode has no links out of the book except "Home".

## 3. Story types

The creator chooses one at the start.

### Bible story
- A retelling of a real Bible passage for children.
- Faithful to the text: no invented events or dialogue that change the meaning.
- The scripture reference (for example "Luke 15:3-7") is stored and shown on the book.
- If the idea matches no real passage, the app says so and offers the nearest real passages.
- Ends with two or three "Talk about it" questions.

### Character-building story
- A new story that teaches one value: honesty, kindness, forgiveness, courage, thankfulness and similar.
- Ends with one supporting Bible verse and two or three "Talk about it" questions.
- Must never be presented as a Bible story.

### Rules for both
- Vocabulary and sentence length fit the chosen age band.
- Gentle tone. Hard passages (violence, death) are handled in an age-appropriate way, or declined for ages 3-5.
- Ideas unsuitable for children are declined with a short, kind message.

## 4. Features

### 4.1 Create a story
Inputs: story type, idea (free text), age band (3-5, 6-8, 9-12), length (6, 10 or 14 pages), picture style.

### 4.2 Prompt generator
Most creators type a short, rough idea. A short idea gives a weak story, so the book is never generated from the raw idea.

1. The creator types the idea and presses **Generate story prompt**.
2. The app expands it into a full story prompt: passage and reference (Bible story) or value (character-building story), main characters, beginning, middle, ending, tone, age band, page count.
3. The generated prompt appears in an editable box. The creator can edit it or press **Try another version**.
4. **Create my story book** always uses the generated prompt. Both the raw idea and the final prompt are saved with the book.

Helpers for creators with no idea:
- **Guided**: pick chips (a value, a Bible character, a main character, a place) and the app writes the idea.
- **Inspire me**: one tap gives three ready-made ideas for the chosen story type and age band.

Both fill the idea box; the Generate story prompt step follows as usual.

### 4.3 Picture style
- Styles are shown as tiles with a sample thumbnail: soft watercolor, classic storybook, bright cartoon, paper cut-out, crayon drawing, clay 3D, flat pastel, pencil sketch.
- After the story prompt is generated, the app marks two styles "Suggested" for that story and age band and preselects the first. The creator can pick any.
- One style applies to the whole book.
- Styles live in a config file so more can be added without code changes.

### 4.4 Illustrations
- One illustration per page, plus a cover.
- The cover picture is drawn without lettering. The app places the title (and, for Bible stories, the reference) on top, so the spelling is always right and the creator can change the title or its position. The cover can be downloaded with or without the title.
- Generated with Nano Banana.
- The same characters must look the same on every page.

### 4.5 Review and edit
- The creator sees every page: picture and words.
- Per page: edit the words by hand, **Rewrite words**, **New picture**, **Approve this page**.
- A character panel shows each character's fixed description; editing it regenerates the reference image.
- The book opens in Read mode only when all pages are approved.

### 4.6 Read mode
- Full-screen, tablet-first, one page at a time.
- Page-turn animation, gentle motion on the illustration, a small tap interaction on each page.
- **Read to me**: narration with each word highlighted as it is spoken.
- Big Back and Next buttons, a page indicator, a Home button.
- Respects the device's reduced-motion setting.

### 4.7 Downloads
- Story book as a print-ready PDF.
- Cover as a PNG image, with or without the title.
- Illustrations as individual PNG images or one ZIP.
- Video as MP4, with its thumbnail as a PNG image.

### 4.8 Story video
- Optional **Make video** action per book.
- Generated with Muse Video 2: one short clip per page, then the clips are joined into one video.
- Runs in the background with per-scene progress (Ready, Making, Waiting) and can be cancelled.
- Shows the cost in video credits before starting.
- Every video gets a thumbnail: the cover picture cropped to the video shape, with the title and a play mark. The creator can pick another page as the thumbnail and download it.

### 4.9 Credits
- Two separate kinds of credits with separate balances and separate packs: **picture credits** and **video credits**.
- Picture credits pay for story books (words, characters, cover, pictures), a new picture, and a new character look.
- Video credits pay for story videos, counted per scene, and for redoing one scene. The thumbnail is included.
- Every action shows its cost and which kind of credit it uses before anything is made.
- Reading and downloading finished books costs nothing.
- Prices and amounts are an open decision.

### 4.10 My books
A simple list of the creator's books, each opening Read mode or the review screen.

## 5. Out of scope for the prototype

- Accounts, login and payments. The mocks show sign in, credits and settings so the design is ready, but the prototype can run without them.
- A public or shared library of books.
- Languages other than English (structure the code so Tagalog and Cebuano can be added later).
- Mobile apps.

## 6. Content and safety rules

- The AI assists; the adult approves. Nothing reaches a child unapproved.
- Bible stories state their reference; character-building stories state that they are new stories.
- Depictions of God and Jesus stay reverent. Open decision: whether to offer a setting that avoids drawing them directly.
- No frightening or violent imagery in any style.
- Image and story prompts always include the age band and a child-safe instruction.

## 7. Success check for the prototype

A creator can go from a one-line idea to an approved book, read it in Read mode with narration, and download the PDF, without touching any setting they do not understand. With no API keys, the same flow works on a built-in sample book.
