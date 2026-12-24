# UI spec

The 19 HTML files in `mock/` are the visual reference (open `mock/index.html`). This file says what each screen does, so the mocks can be turned into working pages.

## Design tokens

| Token | Value | Use |
|---|---|---|
| Ground | `#F2F6FC` | Page background |
| Surface | `#FFFFFF` | Cards, inputs |
| Ink | `#16233F` | Text |
| Muted | `#51607A` | Secondary text |
| Border | `#D6DFEC` | Card and chip borders |
| Primary | `#1F3B8A` | Main buttons, links, selected outlines, Read mode background |
| Accent | `#FFC53D` (border `#E0A100`) | Selected chips, highlighted word, Read to me |
| Accent tint | `#FFF8DF` | Generated story prompt box |
| Success | `#17734A` on `#E3F4EA` | Approved, Ready |
| Warning text | `#8A5A00` | To check |

- Headings: Baloo 2 (600, 700). Body: Nunito (400, 600, 700).
- Radius: 20 px cards, 14 px inputs and tiles, 999 px buttons and chips.
- Touch targets: at least 44 px in Create mode, at least 72 px in Read mode.
- Text contrast at least 4.5:1. Selected states use an outline or fill, not color alone.

## Shared header (Create mode)

App name on the left (links to the create screen), a four-step indicator (1 Idea, 2 Review, 3 Read, 4 Share) and a "My books" link. Completed steps are green, the current step is filled blue.

## Screen 1: Create a story (`mock/05-create-prompt-ready.html`)

Two columns on desktop; the right column stacks under the left on a phone.

Left column, top to bottom:

1. **Heading** "What story shall we make?"
2. **Story type**: two large buttons, "Bible story" and "Character-building story". One is always selected.
3. **Idea card**: a text area labelled "Your idea, in your own words" and the **Generate story prompt** button. The button is disabled while the idea is empty and shows a spinner while generating.
4. **Story prompt card** (yellow tint): hidden until a prompt has been generated. An editable text area, a badge with the story type and scripture reference or value, and **Try another version**. If the idea was declined or matched no passage, this card shows the message and the suggested passage instead.
5. **Child's age**: 3 to 5, 6 to 8, 9 to 12.
6. **Length**: 6, 10 or 14 pages.
7. **Picture style**: eight tiles with sample thumbnails. Two carry a "Suggested" badge once a story prompt exists; the first suggested one is preselected.
8. **Create my story book**: disabled until a story prompt exists. Starts generation and goes to the review screen.

Changing story type, age or length after generating marks the story prompt as out of date and offers to regenerate it.

Right column, "Help me write an idea":

- **Guided chips**: Teach a value, Or a Bible character, Main character and place. The chip groups shown depend on the story type. **Write the idea for me** fills the idea box.
- **Inspire me**: three idea cards and **Three new ideas**. Tapping a card fills the idea box.

## Screen 2: Review and edit (`mock/08-review.html`)

- Title, a badge with the story type and reference, and the age band.
- **Left: page list.** Cover, Page 1..N, Last page, each with "Approved" or "To check". Selecting one loads it in the middle.
- **Middle: the page.** The illustration, an editable text area for the words, and three buttons: **New picture**, **Rewrite words**, **Approve this page**. While a picture regenerates, show a skeleton over the image and keep the old one until the new one arrives.
- **Right: Characters.** Each character's swatch or reference image and fixed description, with **Edit characters**. Editing a description warns that all pictures will be regenerated.
- **Right: progress.** "3 of 7 pages approved", a progress bar, and **Approve all and open book**.

While the book is first generating, pages appear one by one: words first, then each picture as it finishes.

## Screen 3: Read mode (`mock/12-read-page.html`)

Tablet landscape first (1024 x 768), full screen, deep blue background, no Create-mode header.

- **Top:** Home button, book title, "Page 3 of 7".
- **Left panel:** the illustration with slow pan and zoom, and a "Tap the ...!" hint over the tap target.
- **Right panel:** the page text at about 30 px. The word being spoken is highlighted yellow.
- **Bottom:** Back (round), **Read to me** (toggles to Pause), page dots, **Next**.
- The last page shows the closing verse and, for character-building stories, the discussion questions, with a "Read again" button.

On a phone in portrait, the illustration sits above the text.

## Screen 4: Download and video (`mock/15-share.html`)

- **Left: book card.** Cover, title, badges, **Read the book**, "Edit pages".
- **Download:** four cards: Story book (PDF), Cover (PNG with the title on it), Pictures (ZIP), Video (MP4 plus its thumbnail). The video button is disabled until the video is ready.
- **Story video:** the model name, the credit cost, a progress line ("3 of 7 scenes ready"), one tile per scene with Ready, Making or Waiting, **Watch finished scenes** and **Cancel video**. Before a video exists, this card shows only a short explanation, the cost and **Make video**.
- **My books:** a grid of the creator's books and a "Make a new story" tile.

## All screens

| File | Screen | Notes |
|---|---|---|
| `mock/01-landing.html` | Landing page | Start |
| `mock/02-sign-in.html` | Sign in | Start |
| `mock/03-my-books.html` | My books | Start |
| `mock/04-create-start.html` | Create: empty start state | Create |
| `mock/05-create-prompt-ready.html` | Create: story prompt generated | Create |
| `mock/06-create-no-match.html` | Create: idea matches no Bible passage | Create |
| `mock/07-generating.html` | Book being made, with progress | Create |
| `mock/08-review.html` | Review and edit pages | Review |
| `mock/09-cover.html` | Book cover: title, position, download | Review |
| `mock/10-characters.html` | Edit characters | Review |
| `mock/11-read-cover.html` | Read mode: cover | Read mode |
| `mock/12-read-page.html` | Read mode: a story page | Read mode |
| `mock/13-read-end.html` | Read mode: the end, with questions | Read mode |
| `mock/14-read-phone.html` | Read mode on a phone | Read mode |
| `mock/15-share.html` | Downloads (book, cover, pictures, video) and video progress | Share and video |
| `mock/16-make-video.html` | Make a story video (confirm and cost) | Share and video |
| `mock/17-video-ready.html` | Finished video, with thumbnail | Share and video |
| `mock/18-credits.html` | Credits: picture credits and video credits | Account |
| `mock/19-settings.html` | Settings | Account |

## The other screens

- **Landing page:** explains the product in one screen: headline, "Make a story book", "See a sample book", how it works in four steps, who it is for.
- **Sign in:** for adults only. Email sign-in link or Google. Children never sign in.
- **My books:** the adult's home. Filters (all, Bible stories, character-building, not finished), a card per book with its status, and "Make a new story".
- **Create, start state:** the idea box is empty, the story prompt card is hidden, no style is marked Suggested, and "Create my story book" is disabled until a story prompt exists.
- **Create, no matching passage:** when a Bible story idea matches no real passage, the story prompt card is replaced by a message, two real passages to choose from, and "Make it a character-building story instead".
- **Making the book:** shown after "Create my story book". Steps (story written, characters drawn, pictures, read-aloud voice), a progress bar, page thumbnails that fill in as pictures finish, and a button to start checking the pages that are ready. The adult can leave the page.
- **Book cover:** opened from "Cover" in the page list. Shows the cover picture with the title placed on top by the app. Controls: title text, title position (top or bottom), show or hide the Bible reference, "New cover picture", "Approve cover", and downloads with or without the title.
- **Edit characters:** one card per character with its reference picture, name and description, "Try a new look" and "Remove", plus "Add a character". Saving warns that every picture is redrawn, shows the credit cost, and resets approvals.
- **Read mode, cover:** title, story type and reference, "Read to me" and "I will read it myself".
- **Read mode, the end:** "The End", the scripture reference or the closing verse, "Talk about it" questions, "Read again" and "More books".
- **Read mode on a phone:** the same page stacked: picture, words, controls.
- **Make a story video:** shape (wide, tall, square), voice, the number of scenes, the cost and the balance, then "Make the video".
- **Video ready:** the player with optional on-screen words, "Download video (MP4)", "Make a tall version for phones", a thumbnail card (made from the cover, with "Download thumbnail (PNG)" and "Use another page instead"), and a scene list where one scene can be made again.
- **Credits:** two separate kinds, each with its own balance, cost list and packs. Picture credits pay for story books, new pictures and new character looks. Video credits pay for story videos and redone scenes. Every cost shown in the app names the kind of credit. All numbers are placeholders.
- **Settings:** language, read-aloud voice, Bible translation for verses, how Jesus is pictured, Read mode options (movement, tap sounds, auto page turn), and account.

## States to design for on every screen

Loading, empty, error with a retry button, and demo mode (a small "Demo: sample book" badge in the header).
