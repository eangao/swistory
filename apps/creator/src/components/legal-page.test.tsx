/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";

const legal = vi.hoisted(() => ({
  draft: true,
  business: null as string | null,
  contact: null as string | null,
}));
vi.mock("@swistory/shared/legal", async (original) => ({
  ...(await original<typeof import("@swistory/shared/legal")>()),
  get LEGAL_DRAFT() {
    return legal.draft;
  },
  get BUSINESS_NAME() {
    return legal.business;
  },
  get CONTACT_ADDRESS() {
    return legal.contact;
  },
}));

afterEach(cleanup);
beforeEach(() => {
  Object.assign(legal, { draft: true, business: null, contact: null });
});

const DRAFT = "This is a draft. It will be reviewed before swiStories opens to the public.";
const NO_CONTACT = "A contact address will be here before swiStories opens to the public.";

const text = () => screen.getByRole("main").textContent;

describe.each([
  [
    "Terms",
    TermsPage,
    "Effective December 25, 2026",
    [
      "Who we are",
      "For grown-ups",
      "Your account",
      "Your books",
      "You check every page",
      "What you may not do",
      "Credits and payment",
      "Closing your account",
      "Changes",
      "Law",
    ],
  ],
  [
    "Privacy notice",
    PrivacyPage,
    "Effective December 28, 2026",
    [
      "Who holds your data",
      "Children",
      "What we keep",
      "Why",
      "Who works on it for us",
      "Where",
      "How long",
      "Your rights",
      "Delete it yourself",
      "Cookies",
      "Changes",
    ],
  ],
])("%s", (title, Page, effective, sections) => {
  it("has its heading, its date, and every section in order", () => {
    render(<Page />);

    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText(effective)).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.map((heading) => heading.textContent)).toEqual(sections);
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(sections.length);
  });

  it("says it is a draft, only while it is one", () => {
    render(<Page />);
    expect(screen.getByText(DRAFT)).toBeInTheDocument();
    cleanup();

    legal.draft = false;
    render(<Page />);
    expect(screen.queryByText(DRAFT)).toBeNull();
  });

  it("names no vendor and says no banned word", () => {
    render(<Page />);

    expect(text()).not.toMatch(/\b(supabase|cloudflare|vercel|resend|anthropic|fal|paymongo|trigger)\b/i);
    expect(text()).not.toMatch(/\b(users?|generat\w*|viewers?)\b/i);
  });

  it("links home", () => {
    render(<Page />);

    expect(within(screen.getByRole("banner")).getByRole("link", { name: "swiStories" })).toHaveAttribute("href", "/");
  });
});

it("the terms forbid words from a Bible version or a book without the right to use them", () => {
  render(<TermsPage />);

  const section = screen.getByRole("heading", { name: "What you may not do" }).closest("li")!;
  expect(section).toHaveTextContent(
    "Do not put words from a Bible version or a book into your story book unless you have the right to use them.",
  );
});

it("the privacy notice says that the church is kept and sent to the AI services", () => {
  render(<PrivacyPage />);

  const section = (name: string) => screen.getByRole("heading", { name }).closest("li")!;
  expect(section("What we keep")).toHaveTextContent("Your settings, with the name of your church if you give one.");
  expect(section("Who works on it for us")).toHaveTextContent(
    "If you name your church in Settings, it is sent to them too, so that your stories follow what it teaches.",
  );
});

describe("the blanks", () => {
  it("say swiStories, and that an address will come, while unknown", () => {
    render(<TermsPage />);
    expect(text()).toContain("These terms are the agreement between you and swiStories.");
    cleanup();

    render(<PrivacyPage />);
    expect(text()).toContain(`swiStories, which runs swiStories. ${NO_CONTACT}`);
  });

  it("show the real name and address once set", () => {
    Object.assign(legal, { business: "Example Books Inc.", contact: "hello@example.com" });

    render(<TermsPage />);
    expect(text()).toContain("These terms are the agreement between you and Example Books Inc.");
    expect(text()).not.toContain("Inc..");
    cleanup();

    render(<PrivacyPage />);
    expect(text()).toContain("Example Books Inc., which runs swiStories. Write to us at hello@example.com.");
    expect(text()).not.toContain(NO_CONTACT);
  });
});
