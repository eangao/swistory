// What the try-out draws. Made up for looking at: nothing here is a book anybody keeps.
import type { AgeBand, PictureStyle, TitlePosition } from "../../../contract";

export const AGE_BAND: AgeBand = "3-5";

/** Two styles that are unlike each other: a soft one, and one with hard outlines. */
export const BOOK_STYLES: PictureStyle[] = ["soft-watercolor", "bright-cartoon"];

/** Alike in age and unlike in everything else, so a mix-up of the two is seen at once. */
export const CHARACTERS = [
  {
    name: "Lina",
    description: "A girl of six with two black braids tied with yellow ribbons, round glasses, a green dress, and red sandals.",
  },
  {
    name: "Marco",
    description: "A boy of seven with short curly brown hair, an orange striped shirt, blue shorts, and white shoes.",
  },
];

export const PAGES = [
  {
    name: "both",
    scene: "Lina and Marco plant small seeds together in a garden beside a wooden fence on a sunny morning.",
  },
  {
    name: "one",
    scene: "Marco carries a full watering can along a garden path, walking carefully so that no water spills.",
  },
  {
    // A hard moment, told calmly: nobody is hurt, and somebody is there.
    name: "hard-moment",
    scene: "Lina kneels beside a broken flower pot, looking sorry, while Marco puts a kind hand on her shoulder.",
  },
];

export const COVER: { scene: string; titlePosition: TitlePosition } = {
  scene: "Lina and Marco stand in a garden full of flowers, holding a pot with a young sunflower in it.",
  titlePosition: "top",
};

export const JESUS = {
  character: {
    name: "Jesus",
    description: "A man of about thirty with brown hair to his shoulders, a short beard, a cream robe, and brown sandals.",
  },
  page: {
    name: "page",
    scene: "Jesus sits on a grassy hill beside a lake and welcomes two small children who come to him.",
  },
};

/** The one scene of every style's sample, so that only the style differs. */
export const SAMPLE_SCENE =
  "A young shepherd child sits under a leafy tree with a little lamb resting close by, on a green hillside.";
