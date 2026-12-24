# Kickoff prompt

Paste everything in the block below into a new session. If the session can read this repo, the docs in `docs/` give the full detail; the prompt also stands on its own.

```
I want to build a working prototype of a web app that creates illustrated
story books for children. It focuses on two kinds of story: Bible stories
and character-building stories with Christian values. I'm a solo full-stack
developer; my stack is Next.js, TypeScript, Supabase/PostgreSQL, Drizzle and
Zod, so build it that way.

If you can read this repo, read CLAUDE.md and the files in docs/ first
(PRD.md, ARCHITECTURE.md, PROMPTS.md, UI-SPEC.md, BUILD-PLAN.md, and the
HTML mocks in docs/mock/). They are the source of truth; the summary below
is the same plan in short.

WHO USES IT
Two modes. In Create mode a parent, teacher or children's ministry leader
makes a story book. In Read mode a child reads the finished book. Children
never type prompts or see unapproved content: the adult reviews and can edit
or regenerate any page before the book becomes readable. Read mode collects
no data from the child.

THE TWO STORY TYPES
The user chooses one at the start:
1. Bible story: a retelling of a real passage. Stay faithful to the text, add
   no invented events or dialogue that change the meaning, and show the
   scripture reference on the book. If the idea matches no real passage, say
   so and offer the nearest one.
2. Character-building story: a new story that teaches a value (honesty,
   kindness, forgiveness, courage), ending with one supporting Bible verse
   and two or three discussion questions.
The user also picks an age band (3-5, 6-8, 9-12) and a length. Vocabulary and
sentence length must fit the age band. Keep the tone gentle, handle hard
passages (violence, death) in an age-appropriate way, and decline ideas that
are unsuitable for children.

PROMPT GENERATOR
Most users will only type a short, rough idea ("the lost sheep story, make it
gentle"). A short idea gives a weak story, so the book is never generated
from the raw idea. Instead:
1. The user types the idea and presses "Generate story prompt".
2. An LLM expands it into a full story prompt: the passage and scripture
   reference for a Bible story, or the value for a character-building story,
   plus the main characters, the beginning, middle and ending, the tone, the
   age band and the page count.
3. The generated prompt appears in an editable box under the idea. The user
   can edit it or press "Try another version".
4. "Create my story book" always uses the generated prompt, not the raw idea.
   Store both the raw idea and the final prompt with the book.
For users with no idea at all, keep two helpers beside the idea box:
- Guided: the user picks chips (a value, a Bible character, a main character,
  a place) and the app writes the idea for them.
- Inspire me: one tap gives three ready-made ideas for the chosen story type
  and age band.
Both fill the idea box, and the same "Generate story prompt" step follows.

PICTURE STYLE
Offer a set of illustration styles as visual tiles, each with a sample
thumbnail: soft watercolor, classic storybook, bright cartoon, paper cut-out,
crayon drawing, clay 3D, flat pastel, pencil sketch. After the story prompt
is generated, the app marks two styles as "Suggested" for that story and age
band and preselects the first, but the user can pick any. Keep the styles in
a config file (name, thumbnail, style text added to every image prompt) so I
can add more later. One style applies to the whole book.

GENERATION PIPELINE
- Story text: an LLM returns structured JSON validated with Zod: title, story
  type, scripture reference if any, character sheet (fixed visual description
  of each character), and pages, each with text and an illustration prompt.
- Illustrations: one image per page with Nano Banana 2.1 on fal.ai
  (google/nano-banana-2.1, and google/nano-banana-2.1/edit for images that
  use references). The hard part is keeping characters the same on every
  page: first generate a character reference image for each main character
  in the chosen style, then pass those references with every page prompt.
  "New picture" on a page regenerates only that page with the same
  references.
- Video: an optional "Make video" action using Muse Video 2 on fal.ai. Clips
  are 4-30 seconds, so generate one clip per page from that page's
  illustration and text, then stitch them into one video. Run it as a
  background job with progress, since it is slow and costs credits. Check
  fal's model page for the endpoint ID and input schema; do not guess them.

READ MODE
This is what makes the app feel alive for a child. Use GSAP for page-turn
transitions, gentle motion on each illustration (slow pan/zoom, parallax),
word-by-word highlighting synced to narration audio, and small tap
interactions. The illustrations are flat images, so don't promise character
animation. Large touch targets, works on a tablet, respects reduced-motion.

COVER AND THUMBNAIL
The cover picture is generated without lettering; the app renders the title
(and the Bible reference) over it, so the user can change the title and its
position. Every video gets a thumbnail made the same way from the cover, or
from another page the user picks.

DOWNLOADS
The whole book as a print-ready PDF, the cover as a PNG with or without the
title, the illustrations as individual images or a zip, and the video as MP4
with its thumbnail as a PNG.

CREDITS
Two separate kinds with separate balances: picture credits (story books, new
pictures, new character looks) and video credits (story videos per scene,
redone scenes). They are never converted into each other, and every action
shows its cost and which kind it uses. Buying credits is out of scope for
the prototype; model the balances and show the costs.

PROTOTYPE SCOPE
I want to click through the full flow: choose story type -> get or write an
idea -> generate story prompt -> pick picture style -> generate book ->
review and edit -> read with animation -> download -> make video. Put every
AI call behind a provider interface, and include a demo mode with one
complete sample book (text, placeholder illustrations, sample narration) and
canned prompt-generator results, so every screen works with no API keys.
With keys in .env, the same flow uses the real services. Skip auth, payments
and a public library for now; a simple "My books" list is enough. English
first, structured so Tagalog and Cebuano can be added later.

HOW TO WORK
Follow the layout of the HTML mocks in docs/mock/ (open index.html for the
list of all 19 screens). Build in the phase order of BUILD-PLAN.md, starting with demo mode.
Before writing code, give me a short plan: screens, data model and the
provider interface. Ask me anything that would change the design, then build
phase by phase and stop after each phase so I can check it.
```
