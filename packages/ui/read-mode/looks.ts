// The class lists more than one part of Read mode wears.
// No variant: the stacked layout. `landscape:`: beside. `landscape:[@media(max-height:500px)]:`: a phone on its side.

/** A ring that shows on the blue around the book. */
export const FOCUS_ON_BLUE =
  "outline-none focus-visible:outline-4 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-swi-accent";

/**
 * A big button or link. A colour and a shape go with it, and with a size its line height, after it:
 * cn() drops a `leading-*` that comes before a `text-[..px]`.
 */
export const BIG_BUTTON = `inline-flex min-h-swi-touch-read shrink-0 cursor-pointer items-center justify-center rounded-swi-pill font-display text-center font-bold text-swi-ink ${FOCUS_ON_BLUE}`;
export const YELLOW = "bg-swi-accent";
export const WHITE = "bg-swi-surface";

/** In a bottom bar: shares the width when stacked, as wide as its words when beside. */
export const BAR_WORDS =
  "min-w-0 flex-1 gap-2 px-2 text-[20px] leading-none landscape:flex-none landscape:gap-3 landscape:px-8 landscape:text-[26px]";

/**
 * The white sheet. It fills the positioned element it is put in, up to its largest size on a
 * wide desktop, in the middle of it. It does not clip, because the folding page rises above it. Its parts are measured from it.
 */
export const SHEET =
  "absolute inset-0 m-auto max-w-[1200px] rounded-[24px] bg-swi-surface text-swi-ink [container-type:size] landscape:max-h-[675px]";
export const SHEET_PARTS = "flex size-full flex-col p-2.5 landscape:flex-row landscape:p-0 landscape:pl-4";
/**
 * The place of the picture, and of the label under it. What is taken off the height beside is the
 * room for the label and the space around the two: 106px, and 66px on a phone on its side.
 */
export const SHEET_PICTURE =
  "w-[min(100%,55cqh*4/3)] shrink-0 self-center landscape:mt-[18px] landscape:w-[min(60.4cqw,(100cqh-106px)*4/3)] landscape:self-start landscape:[@media(max-height:500px)]:mt-2 landscape:[@media(max-height:500px)]:w-[min(60.4cqw,(100cqh-66px)*4/3)]";
/**
 * The words beside or below the picture. Only they scroll; what is in them is centred when it fits, with `my-auto`.
 * The touch classes are the stage's again: a browser asks the box that scrolls, and would take a swipe for itself.
 */
export const SHEET_WORDS =
  "relative flex min-h-0 min-w-0 flex-1 flex-col touch-pan-y touch-pinch-zoom overflow-y-auto px-2 py-1.5 landscape:px-8 landscape:py-6 landscape:[@media(max-height:500px)]:px-5 landscape:[@media(max-height:500px)]:py-3";
