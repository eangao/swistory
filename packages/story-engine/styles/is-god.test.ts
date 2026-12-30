import { isGod } from "./is-god";

describe("isGod", () => {
  it.each([
    "God",
    " GOD ",
    "God the Father",
    "God, the Father",
    "Father God",
    "The Lord God",
    "The Lord God Almighty",
    "The Almighty",
    "The Most High",
    "God of Israel",
    "Yahweh",
    "Heavenly Father",
    "Our Father in Heaven",
    "The voice of God",
    "God (in the burning bush)",
    "God Himself",
    "Mighty God",
    "The God of Abraham, Isaac, and Jacob",
    "The God of Abraham, the God of Isaac, and the God of Jacob",
  ])("yes: %s", (name) => {
    expect(isGod(name)).toBe(true);
  });

  it.each([
    "God's angel",
    "God’s people",
    "Angel of God",
    "The Son of God",
    "A man of God",
    "The God-fearing soldier",
    "The god Dagon",
    "Father Abraham",
    "The father",
    "The Father",
    "The Lord",
    "Godfrey",
    "Abraham and God",
    "God and Abraham",
    "God and Israel",
    "The God of Abraham and Sarah",
    "The mighty king",
    "Jesus",
    "The high priest",
    "Angel from Heaven",
    "",
  ])("no: %s", (name) => {
    expect(isGod(name)).toBe(false);
  });
});
