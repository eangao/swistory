import { renderToString } from "react-dom/server";
import { ReadMode } from "./index";
import { shepherd } from "./test-books";

it("draws the cover on a server, with no browser value", async () => {
  const book = await shepherd();
  expect(typeof window).toBe("undefined");

  const html = renderToString(
    <ReadMode
      book={book}
      backHref="/books"
      settings={{ movement: true, tapSounds: true, autoPageTurn: true }}
    />,
  );

  expect(html).toContain(book.title);
  expect(html).toContain("Read to me");
  expect(html).toContain("I will read it myself");
  expect(html).toContain("The cover");
  expect(html).not.toContain(book.pages[0]!.text);
});
