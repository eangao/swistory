import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { entryPoints, strayServerDirectives, type EntryPoint } from "@/testing/entry-points";

// Every page, route handler, and server action calls the gate itself, so a forgotten one fails
// here. Named by file from src/, and `file#function` for one action. A name that no longer
// exists fails too.

/** Open to anyone, or it checks the session itself. */
const NO_GATE: string[] = [
  "app/page.tsx",
  // Ends a session whose account is gone, which the gate itself sends here.
  "app/auth/ended/route.ts",
  // The ways in, for somebody with no session yet.
  "app/auth/callback/route.ts",
  "app/sign-in/page.tsx",
  "server/sign-in-actions.ts#requestEmailCode",
  "server/sign-in-actions.ts#verifyEmailCode",
  "server/sign-in-actions.ts#signInWithGoogle",
  "app/privacy/page.tsx",
  "app/terms/page.tsx",
  // The public sample book and its files, which are in the repo.
  "app/sample/page.tsx",
  "app/sample-files/[...key]/route.ts",
];

/**
 * May call getAccount in place of requireAccount: only the consent page, its action, signing out
 * (`signInAgain` signs out on the way to a new sign in), and deleting the account, which somebody
 * who refuses new terms can still do.
 */
const NO_CONSENT_NEEDED: string[] = [
  "app/consent/page.tsx",
  "app/consent/delete/page.tsx",
  "server/consent-actions.ts#acceptConsent",
  "server/session-actions.ts#signOut",
  "server/delete-account-actions.ts#deleteAccount",
  "server/delete-account-actions.ts#signInAgain",
];

const src = fileURLToPath(new URL("..", import.meta.url));

const sources = readdirSync(src, { recursive: true, encoding: "utf8" })
  .map((file) => file.split(sep).join("/"))
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => ({ file, text: readFileSync(join(src, file), "utf8") }));

const found = sources.flatMap(({ file, text }) => entryPoints(file, text));

const nameOf = ({ file, name, kind }: EntryPoint) => (kind === "action" ? `${file}#${name}` : file);

function ungated(points: EntryPoint[], noGate: string[] = [], noConsentNeeded: string[] = []) {
  return points
    .filter((point) => {
      const listed = (list: string[]) => list.includes(nameOf(point));
      return !point.calls.has("requireAccount") && !listed(noGate) && !(point.calls.has("getAccount") && listed(noConsentNeeded));
    })
    .map(({ file, name }) => `${file}#${name}`);
}

describe("gate coverage", () => {
  it("every page, route handler, and action calls the gate", () => {
    expect(found.map(nameOf)).toContain("app/page.tsx");
    expect(ungated(found, NO_GATE, NO_CONSENT_NEEDED)).toEqual([]);
  });

  it("no action is written inline, where the check cannot see it", () => {
    expect(sources.flatMap(({ file, text }) => strayServerDirectives(file, text))).toEqual([]);
  });

  it("the lists name only what exists", () => {
    const names = found.map(nameOf);
    expect([...NO_GATE, ...NO_CONSENT_NEEDED].filter((name) => !names.includes(name))).toEqual([]);
  });
});

describe("the check itself", () => {
  const check = (file: string, source: string) => ungated(entryPoints(file, source));

  it("passes a page and a route handler that call the gate", () => {
    expect(check("app/a/page.tsx", "export default async function A() { await requireAccount(); return <p>A</p>; }")).toEqual([]);
    expect(check("app/a/page.tsx", "async function A() { const a = await requireAccount(); return a; }\nexport default A;")).toEqual([]);
    expect(check("app/a/route.ts", "export async function GET() { await requireAccount(); }")).toEqual([]);
  });

  it("counts no call in a comment or a string", () => {
    const page = 'export default async function A() { /* await requireAccount() */ // await requireAccount()\n return "await requireAccount()"; }';

    expect(check("app/a/page.tsx", page)).toEqual(["app/a/page.tsx#default"]);
  });

  it("counts no call that is not awaited, since the page would carry on", () => {
    expect(check("app/a/page.tsx", "export default async function A() { requireAccount(); }")).toHaveLength(1);
    expect(
      check("app/a/page.tsx", "export default async function A() { await Promise.all([requireAccount(), b()]); }"),
    ).toEqual([]);
  });

  it("counts no call in another function of the file", () => {
    const page = "export async function generateMetadata() { await requireAccount(); }\nexport default function A() {}";

    expect(check("app/a/page.tsx", page)).toEqual(["app/a/page.tsx#default"]);
  });

  it("checks each method of a route handler", () => {
    const route = "export async function GET() { await requireAccount(); }\nexport const POST = async () => {};\nexport const dynamic = 'auto';";

    expect(check("app/a/route.ts", route)).toEqual(["app/a/route.ts#POST"]);
  });

  it("checks each action of a file", () => {
    const actions = `// A note first.
"use server";
export type State = { ok: boolean };
export async function save() { await requireAccount(); }
export async function remove() { await db(); }
export const rename = async () => {};
const hide = async () => {};
export { hide, hide as conceal };
async function helper() {}`;

    expect(check("server/a-actions.ts", actions)).toEqual([
      "server/a-actions.ts#remove",
      "server/a-actions.ts#rename",
      "server/a-actions.ts#hide",
      "server/a-actions.ts#conceal",
    ]);
  });

  it("fails an export it cannot see into", () => {
    const actions = '"use server";\nexport { save } from "./save";\nexport * from "./more";\nexport const wrapped = wrap(async () => { await requireAccount(); });';

    expect(check("server/a-actions.ts", actions)).toEqual([
      "server/a-actions.ts#wrapped",
      "server/a-actions.ts#save",
      "server/a-actions.ts#*",
    ]);
    expect(check("app/a/route.ts", "export const { GET, POST } = handlers;")).toHaveLength(1);
    expect(check("app/a/page.tsx", 'export { default } from "./other";')).toHaveLength(1);
  });

  it("takes getAccount only where consent is not needed", () => {
    const points = entryPoints("server/a-actions.ts", '"use server";\nexport async function leave() { await getAccount(); }');

    expect(ungated(points)).toEqual(["server/a-actions.ts#leave"]);
    expect(ungated(points, [], ["server/a-actions.ts#leave"])).toEqual([]);
  });

  it.each([
    ["a function", 'export default function A() {\n  async function save() {\n    "use server";\n  }\n}', 3],
    ["an arrow", "export default function A() {\n  return <form action={async () => { 'use server'; }} />;\n}", 2],
    ["a method", 'const a = {\n  async save() {\n    "use server";\n  },\n};', 3],
    ["a file, after an import", 'import { a } from "a";\n"use server";', 2],
    ["a file, after another directive", '"use strict";\n"use server";', 2],
  ])("fails a server directive inside %s", (_, source, line) => {
    expect(strayServerDirectives("app/a/page.tsx", source)).toEqual([`app/a/page.tsx:${line}`]);
  });

  it("passes the directive that opens a file, and the words anywhere else", () => {
    const source = '// A note.\n"use server";\nconst a = "use server"; // "use server";\nsave("use server");';

    expect(strayServerDirectives("server/a-actions.ts", source)).toEqual([]);
  });

  it("leaves other files alone", () => {
    expect(entryPoints("server/a.ts", "export async function a() {}")).toEqual([]);
  });
});
