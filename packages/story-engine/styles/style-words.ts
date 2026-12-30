import type { PictureStyle } from "../contract";

/**
 * What each style looks like, in every picture prompt. None speaks of bare paper or a soft edge: the
 * model then leaves a border around the picture.
 */
export const STYLE_WORDS: Record<PictureStyle, string> = {
  "soft-watercolor": "Soft watercolor painting, light washes, gentle pastel colors, clear shapes.",
  "classic-storybook": "Classic hand-painted storybook illustration, warm golden light, rich detail, soft brushwork.",
  "bright-cartoon": "Bright cartoon style, bold clean outlines, flat cheerful colors, friendly rounded shapes.",
  "paper-cutout": "Layered cut-out collage of colored paper, simple shapes, soft shadows between the layers.",
  "crayon-drawing": "Wax crayon drawing, childlike and warm, visible crayon strokes, rich color everywhere.",
  "clay-3d": "Soft 3D clay models, rounded forms, even soft light, gentle colors.",
  "flat-pastel": "Flat illustration in pastel colors, simple geometric shapes, no outlines, clear contrast between shapes.",
  "pencil-sketch": "Colored pencil drawing, light hatching, soft colors, every part colored in.",
};
