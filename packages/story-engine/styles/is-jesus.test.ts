import { isJesus, namesJesus } from "./is-jesus";

const his = [
  "Jesus",
  "JESUS",
  " jesus ",
  "Jesús",
  "Christ",
  "Baby Jesus",
  "Young Jesus",
  "The Risen Jesus",
  "Jesus Christ",
  "Christ Jesus",
  "Jesus of Nazareth",
  "The Lord Jesus",
  "The Boy Jesus",
  "The Christ Child",
  "King Jesus",
  "Twelve-year-old Jesus",
  "Jesus the Good Shepherd",
  "Jesus, the Son of God",
  "Jesus (as a child)",
  "Jesus (teaching)",
  "The Good Shepherd (Jesus)",
];

describe("isJesus", () => {
  it.each(his)("in a Bible story, yes: %s", (name) => {
    expect(isJesus("bible", name)).toBe(true);
  });

  it.each([
    "Mary, the mother of Jesus",
    "Mother of Jesus",
    "Mary (mother of Jesus)",
    "Jesus' disciple",
    "Jesus’ mother",
    "Jesus's friend",
    "A follower of Christ",
    "Jesus Barabbas",
    "Jesus (Barabbas)",
    "Jesus Justus",
    "Joshua",
    "Christian",
    "Christopher",
    "The Good Shepherd",
    "The boy",
  ])("in a Bible story, no: %s", (name) => {
    expect(isJesus("bible", name)).toBe(false);
  });

  it.each(his)("in a character-building story, or with no kind, never: %s", (name) => {
    expect(isJesus("character", name)).toBe(false);
    expect(isJesus(undefined, name)).toBe(false);
  });
});

describe("namesJesus", () => {
  it.each(["A picture of Jesus on the wall.", "The children play CHRIST in the stable.", "Jesus’ robe", "Jesús"])(
    "yes: %s",
    (text) => expect(namesJesus(text)).toBe(true),
  );

  it.each(["Christmas morning.", "Christopher helps Christina.", "A Christian family prays."])("no: %s", (text) =>
    expect(namesJesus(text)).toBe(false),
  );

  it("a child of that name in the book is not him, but Jesus Christ still is", () => {
    expect(namesJesus("Jesus shares his bread.", ["Ana", "Jesus"])).toBe(false);
    expect(namesJesus("Jesus shares his bread.", ["Jesus Rivera"])).toBe(false);
    expect(namesJesus("Jesus looks at a picture of Christ.", ["Jesus"])).toBe(true);
    expect(namesJesus("A play of Jesus.", ["Jesus Christ"])).toBe(true);
    expect(namesJesus("A play of Jesus.", ["Jesus of Nazareth"])).toBe(true);
    expect(namesJesus("A play of Jesus.", ["Jesus's friend"])).toBe(true);
  });
});
