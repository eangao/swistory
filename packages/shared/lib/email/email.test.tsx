const resendSend = vi.fn();
const resendKeys: string[] = [];
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: resendSend };
    constructor(key: string) {
      resendKeys.push(key);
    }
  },
}));

const email = { to: "parent@example.com", subject: "Your book is ready", react: <p>Ready</p> };

async function load() {
  vi.resetModules();
  return import("./index");
}

beforeEach(() => {
  resendSend.mockReset();
  resendKeys.length = 0;
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("EMAIL_FROM", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the recording sender", () => {
  it("keeps the email and sends nothing", async () => {
    const { createRecordingSender } = await load();
    const sender = createRecordingSender();

    const result = await sender.send(email);

    expect(result.id).toMatch(/^recorded-1$/);
    expect(sender.sent).toEqual([email]);
    expect(resendSend).not.toHaveBeenCalled();
  });
});

describe("the Resend sender", () => {
  it("sends through Resend with the from address", async () => {
    resendSend.mockResolvedValue({ data: { id: "email_123" }, error: null });
    const { createResendSender } = await load();

    const result = await createResendSender("re_test", "swiStories <noreply@swistories.com>").send(email);

    expect(result).toEqual({ id: "email_123" });
    expect(resendKeys).toEqual(["re_test"]);
    expect(resendSend).toHaveBeenCalledWith({
      from: "swiStories <noreply@swistories.com>",
      to: "parent@example.com",
      subject: "Your book is ready",
      react: email.react,
    });
  });

  it("rejects with Resend's message when Resend refuses", async () => {
    resendSend.mockResolvedValue({ data: null, error: { name: "validation_error", message: "Invalid `to` field." } });
    const { createResendSender } = await load();

    await expect(createResendSender("re_test", "a@swistories.com").send(email)).rejects.toThrow(
      "Email was not sent: Invalid `to` field.",
    );
  });
});

describe("getEmailSender", () => {
  it("records when there is no Resend key, so the app runs with no keys", async () => {
    const { getEmailSender } = await load();

    await getEmailSender().send(email);

    expect(resendSend).not.toHaveBeenCalled();
  });

  it("uses Resend when the key is set, from the default address", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_live");
    resendSend.mockResolvedValue({ data: { id: "email_1" }, error: null });
    const { getEmailSender } = await load();

    await getEmailSender().send(email);

    expect(resendKeys).toEqual(["re_live"]);
    expect(resendSend).toHaveBeenCalledWith(expect.objectContaining({ from: "swiStories <noreply@swistories.com>" }));
  });

  it("uses EMAIL_FROM when it is set", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_live");
    vi.stubEnv("EMAIL_FROM", "swiStories <books@swistories.com>");
    resendSend.mockResolvedValue({ data: { id: "email_1" }, error: null });
    const { getEmailSender } = await load();

    await getEmailSender().send(email);

    expect(resendSend).toHaveBeenCalledWith(expect.objectContaining({ from: "swiStories <books@swistories.com>" }));
  });

  it("gives the same sender each time", async () => {
    const { getEmailSender } = await load();

    expect(getEmailSender()).toBe(getEmailSender());
  });
});
