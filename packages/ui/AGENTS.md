# @swistory/ui

## Overview

The look both apps share: the theme tokens, the shadcn `base-nova` components, and the GSAP wrapper. Read mode (`read-mode/`) is one component, `ReadMode`, used by the creator's preview and by swistories.com through `@swistory/ui/read-mode`.

## Key files

| File | Owns |
|---|---|
| `styles/theme.css` | Every `--swi-*` token, the shadcn role variables mapped onto them, and the `@theme` bridge that turns them into Tailwind utilities. The only file where a colour is written. |
| `styles/theme.test.ts` | Holds each token to the mock's value and proves the text pairs reach 4.5:1 |
| `styles/read-theme.ts` | `readTokens()` and `contrast()`, for tests |
| `components/button.tsx` | `Button` and `buttonVariants`: `default`, `outline`, `ghost`, `accent`; sizes `sm`, `default`, `lg` |
| `components/input.tsx`, `field.tsx`, `checkbox.tsx`, `switch.tsx`, `select.tsx` | The form parts. `Field` ties the label, the hint, and the error to its control. |
| `components/badge.tsx`, `card.tsx`, `alert.tsx`, `menu.tsx` | A state chip, a panel, a message (`danger` interrupts a screen reader, `notice` waits), the drop down menu |
| `lib/utils.ts` | `cn()` |
| `lib/gsap.ts` | `gsap` and `shouldSkipAnimations()`; the only file that imports `gsap` |
| `read-mode/index.ts` | `ReadMode` and `toReadBook`, all an app imports of Read mode |
| `read-mode/` | `reading.ts` the rules, as a pure function; `voice.ts` the one sound element; `movement.ts` every GSAP call; `read-mode.tsx` and the `use-*.ts` files join them to the screens |
| `components.json` | shadcn `base-nova` for this package |
| `fonts/` | Baloo 2 and Nunito as files, with their licences. Each app's root layout loads them with `next/font/local`, so a build fetches nothing. Never `next/font/google`. |

## Tokens

| Utility | For |
|---|---|
| `bg-swi-ground`, `bg-swi-surface`, `bg-swi-surface-soft`, `bg-swi-track` | page, cards and inputs, quiet panels, tracks and dividers |
| `border-swi-border`, `border-swi-border-strong` | cards and chips; unselected choices |
| `text-swi-ink`, `text-swi-ink-muted` | text; secondary text |
| `bg-swi-primary`, `hover:bg-swi-primary-hover`, `text-swi-primary-fg` | main buttons, links, selected outlines |
| `bg-swi-accent`, `border-swi-accent-border`, `bg-swi-accent-tint`, `bg-swi-accent-soft`, `text-swi-accent-ink` | selected chips, the lit word, the story plan box |
| `text-swi-success` on `bg-swi-success-tint`, `text-swi-warning-ink`, `text-swi-danger` | Approved and Ready; To check; errors |
| `rounded-swi-card` (20px), `-field` (14px), `-tile` (12px), `-chip` (8px), `-pill` | shape |
| `min-h-swi-touch` (44px), `min-h-swi-touch-read` (72px) | the smallest control: creator screens; Read mode |
| `border-(length:--swi-border-width)` | the mock's 1.5px line |
| `font-display`, `font-sans` | Baloo 2 for headings; Nunito for body |

## Commands

```bash
npm run typecheck --workspace @swistory/ui
npx vitest run packages/ui            # from the repo root
```

## Conventions

- Add a shadcn component in the `base-nova` style to `components/`, then restyle it with the token utilities. A cloud session cannot reach the shadcn registry: copy the component from SwiVerse's `src/components/ui/`, change `@/lib/utils` to `../lib/utils`, and replace its colours and radii with `swi` utilities.
- Consumers import `@swistory/ui/components/<name>`, `@swistory/ui/lib/<name>`, `@swistory/ui/styles/theme.css`. Inside this package import by relative path.
- An app gives `ReadMode` what `toReadBook(bookView, { voiceId })` returns, made on the server, and never a `BookView`: that would send the parent's idea, story plan, and id to every reader.
- Read mode cannot ask for new file addresses. The caller signs a real book's for 12 hours when it builds the `BookView`.
- Components are server components unless they need state, effects, or GSAP.
- Every component has a test beside it, starting with `/** @vitest-environment jsdom */`.
- Text on a background must reach 4.5:1. A new pairing is added to `styles/theme.test.ts` first.
- A selected state shows with an outline or a fill, never with colour alone.

## Gotchas

- `outline-none` beats `focus-visible:outline-2` in Tailwind 4: a control that sets it also needs `focus-visible:outline-solid`, or keyboard focus shows nothing.
- Run a menu item's action from `onClick`. A submit button in the menu is gone before the form is sent.
- Changing a token's value fails `styles/theme.test.ts` on purpose. The look is the engineer's; change the test only with his word.
- Tailwind scans this package because the app's `globals.css` has an `@source` line for it. A new app needs the same line.
- GSAP is for Read mode only. Ask `shouldSkipAnimations()` before every animation; it is true for reduced motion and on the server.
- The theme is light only. The Read mode background is `--swi-primary`, set where Read mode is built, not a second theme.
