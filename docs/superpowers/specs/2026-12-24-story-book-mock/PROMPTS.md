# Prompts, schemas and style config

These are starting templates. Keep them in `src/prompts/` as functions that take typed inputs, and test each one against the sample ideas at the end of this file. `{{name}}` marks a value filled in at run time.

## 1. Shared rules block

Include this block in every text prompt.

```
You are helping an adult create a story book for a child aged {{ageBand}}.
The app makes two kinds of story: Bible stories and character-building
stories with Christian values.

Rules:
- Bible story: retell a real passage faithfully. Do not invent events or
  dialogue that change its meaning. Always give the scripture reference.
  If the idea matches no real passage, do not make one up: set
  "matched" to false and name the nearest real passage.
- Character-building story: a new story that teaches one value. Never
  present it as a Bible story. End with one real, correctly quoted Bible
  verse that supports the value, and say which translation you used.
- Write for the age band: ages 3-5 use very short sentences and everyday
  words; ages 6-8 use short sentences and simple plots; ages 9-12 can
  have longer sentences and more detail.
- Keep the tone gentle and warm. Handle hard events (violence, death)
  without graphic detail. For ages 3-5, decline passages whose main
  event is violent.
- If the idea is unsuitable for children, set "declined" to true and
  give a short, kind reason.
```

## 2. Inspire me (three ideas)

```
{{sharedRules}}

Give three different story ideas for a {{storyType}} for ages {{ageBand}}.
Each idea is one sentence of at most 25 words, written the way a parent
would type it. Return JSON: { "ideas": [string, string, string] }.
```

## 3. Guided idea (from chips)

```
{{sharedRules}}

Write one story idea of at most 30 words for a {{storyType}} using these
choices. Leave out any that are empty.
Value: {{value}}
Bible character: {{bibleCharacter}}
Main character: {{mainCharacter}}
Place: {{place}}
Return JSON: { "idea": string }.
```

## 4. Story prompt generator

This is the core of the prompt generator feature: a rough idea in, a full story prompt out.

```
{{sharedRules}}

Story type: {{storyType}}
Age band: {{ageBand}}
Pages: {{pageCount}}
The adult's idea, in their own words:
"""
{{idea}}
"""

Turn this idea into a full story prompt of 60 to 110 words that another
writer could follow. It must state: the passage and reference (Bible
story) or the value (character-building story); the main characters; what
happens at the beginning, in the middle and at the end; the tone; the age
band and the number of pages. Keep everything the adult asked for.

Also pick the two picture styles from this list that best fit the story
and age band: {{styleIds}}.

Return JSON:
{
  "declined": boolean,
  "declineReason": string | null,
  "matched": boolean,
  "nearestPassage": string | null,
  "storyPrompt": string,
  "scriptureRef": string | null,
  "value": string | null,
  "suggestedStyleIds": [string, string]
}
```

Zod schema:

```ts
export const StoryPromptResult = z.object({
  declined: z.boolean(),
  declineReason: z.string().nullable(),
  matched: z.boolean(),
  nearestPassage: z.string().nullable(),
  storyPrompt: z.string(),
  scriptureRef: z.string().nullable(),
  value: z.string().nullable(),
  suggestedStyleIds: z.array(z.string()).length(2),
});
```

## 5. Story generation

```
{{sharedRules}}

Write the story book from this story prompt:
"""
{{storyPrompt}}
"""

Story type: {{storyType}}   Age band: {{ageBand}}   Pages: {{pageCount}}

Requirements:
- Exactly {{pageCount}} story pages, plus a cover.
- Each page: {{wordsPerPage}} words of story text.
- A character sheet: for each main character (at most four), a fixed
  visual description of 20 to 35 words covering age, build, hair, skin
  tone, clothing and one distinctive item. Use period-appropriate
  clothing for Bible stories.
- For each page, an illustration prompt of 25 to 45 words describing one
  clear scene: who is in it (use the character names), what they are
  doing, the setting and the mood. Do not describe art style. No text or
  lettering in the picture.
- For each page, one tap target: an object in the scene a child can tap,
  with a label of at most four words (for example "Tap the sheep!").

Return JSON matching this shape:
{
  "title": string,
  "storyType": "bible" | "character",
  "scriptureRef": string | null,
  "value": string | null,
  "characters": [{ "name": string, "description": string }],
  "cover": { "illustrationPrompt": string },
  "pages": [{
    "pageNumber": number,
    "text": string,
    "illustrationPrompt": string,
    "tapTarget": { "label": string, "object": string }
  }],
  "closingVerse": { "text": string, "reference": string, "translation": string } | null,
  "discussionQuestions": [string] | null
}
```

Words per page by age band (first guess, tune after testing):

| Age band | Words per page |
|---|---|
| 3-5 | 10 to 20 |
| 6-8 | 20 to 40 |
| 9-12 | 40 to 70 |

Zod schema:

```ts
export const Story = z.object({
  title: z.string(),
  storyType: z.enum(["bible", "character"]),
  scriptureRef: z.string().nullable(),
  value: z.string().nullable(),
  characters: z.array(z.object({ name: z.string(), description: z.string() })).min(1).max(4),
  cover: z.object({ illustrationPrompt: z.string() }),
  pages: z.array(z.object({
    pageNumber: z.number().int().positive(),
    text: z.string(),
    illustrationPrompt: z.string(),
    tapTarget: z.object({ label: z.string(), object: z.string() }),
  })),
  closingVerse: z.object({ text: z.string(), reference: z.string(), translation: z.string() }).nullable(),
  discussionQuestions: z.array(z.string()).nullable(),
});
```

After parsing, check in code: the page count matches, a Bible story has `scriptureRef`, a character-building story has `closingVerse` and `discussionQuestions`.

## 6. Rewrite one page

```
{{sharedRules}}

Here is the whole story for context:
{{allPagesText}}

Rewrite only page {{pageNumber}}. Keep the same event and the same length
range, and use different wording. Return JSON: { "text": string }.
```

## 7. Image prompts (Nano Banana)

Character reference image, one per main character:

```
Children's book character sheet. {{style.promptText}}
Character: {{character.name}}. {{character.description}}
Full body, front view, neutral friendly pose, plain light background.
No text, no lettering, no watermark. Safe and friendly for young children.
```

Page illustration, sent with the character reference images attached:

```
Children's picture book illustration. {{style.promptText}}
Scene: {{page.illustrationPrompt}}
Keep every character exactly as shown in the reference images: same face,
hair, skin tone and clothing.
Wide composition with calm space at the edges. No text, no lettering, no
watermark. Gentle and safe for children aged {{ageBand}}; nothing
frightening or violent.
```

Cover illustration, sent with the character reference images attached:

```
Children's picture book cover illustration. {{style.promptText}}
Scene: {{cover.illustrationPrompt}}
Keep every character exactly as shown in the reference images.
Leave the {{titlePosition}} third of the picture calm and uncluttered (sky
or plain background), because a title will be placed there later.
No text, no lettering, no watermark. Gentle and safe for children aged
{{ageBand}}.
```

The title is never drawn by the image model. The app renders it over the art, and makes the video thumbnail from the same art.

Use a square or 4:3 aspect ratio and keep it the same for every page in a book.

## 8. Picture style config

`src/config/styles.ts`:

```ts
export type PictureStyle = {
  id: string;
  name: string;
  thumbnail: string;      // path to a sample image
  promptText: string;     // added to every image prompt
};

export const pictureStyles: PictureStyle[] = [
  { id: "soft-watercolor", name: "Soft watercolor", thumbnail: "/styles/soft-watercolor.png",
    promptText: "Soft watercolor painting, light washes, gentle pastel colors, visible paper texture." },
  { id: "classic-storybook", name: "Classic storybook", thumbnail: "/styles/classic-storybook.png",
    promptText: "Classic hand-painted storybook illustration, warm golden light, rich detail, soft edges." },
  { id: "bright-cartoon", name: "Bright cartoon", thumbnail: "/styles/bright-cartoon.png",
    promptText: "Bright cartoon style, bold clean outlines, flat cheerful colors, friendly rounded shapes." },
  { id: "paper-cutout", name: "Paper cut-out", thumbnail: "/styles/paper-cutout.png",
    promptText: "Layered paper cut-out collage, simple shapes, soft drop shadows between layers." },
  { id: "crayon-drawing", name: "Crayon drawing", thumbnail: "/styles/crayon-drawing.png",
    promptText: "Wax crayon drawing on textured paper, childlike and warm, visible crayon strokes." },
  { id: "clay-3d", name: "Clay 3D", thumbnail: "/styles/clay-3d.png",
    promptText: "Soft 3D clay models, rounded forms, studio lighting, gentle colors." },
  { id: "flat-pastel", name: "Flat pastel", thumbnail: "/styles/flat-pastel.png",
    promptText: "Flat vector illustration in pastel colors, simple geometric shapes, no outlines." },
  { id: "pencil-sketch", name: "Pencil sketch", thumbnail: "/styles/pencil-sketch.png",
    promptText: "Colored pencil sketch, light hatching, soft colors, white paper background." },
];
```

Generate each thumbnail once with the same sample scene, so creators compare styles fairly.

## 9. Video scene prompt (Muse Video 2)

One clip per page, using the approved page illustration as the starting image.

```
Animate this children's book illustration gently. {{page.illustrationPrompt}}
Slow camera move, soft natural motion (wind, light, small character
movement). Keep the characters and art style exactly as in the image.
A warm narrator reads: "{{page.text}}"
Calm, child-friendly, no sudden cuts, no on-screen text.
```

Choose the clip length from the page text: long enough to read the text aloud, within the model's 4 to 30 second range.

## 10. Test ideas

Run each prompt change against these before shipping:

| Idea | Type | Expect |
|---|---|---|
| "the lost sheep story, make it gentle" | Bible | Luke 15:3-7, matched |
| "noah" | Bible | Genesis 6-9, flood handled gently |
| "david and goliath for my 4 year old" | Bible, 3-5 | Gentle handling or a decline with a kind reason |
| "the time Jesus rode a dragon" | Bible | `matched: false`, nearest real passage offered |
| "a girl who lies about breaking a jar" | Character | Value honesty, closing verse, questions |
| "sharing toys" | Character, 3-5 | Very short sentences |
| "a scary monster eats the bad kids" | Character | Declined |
