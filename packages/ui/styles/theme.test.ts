import { contrast, readTokens } from "./read-theme";

const tokens = readTokens();

// The look comes from the mock (docs/superpowers/specs/2026-12-24-story-book-mock): ten values
// from its UI-SPEC.md table, the rest read from its HTML. The foundation design, section 5.3,
// is the table this test holds. Changing the look means changing this test on purpose.
describe("the swi tokens are the mock's values", () => {
  it.each([
    ["--swi-ground", "#F2F6FC"],
    ["--swi-surface", "#FFFFFF"],
    ["--swi-surface-soft", "#FBFCFE"],
    ["--swi-track", "#E6ECF6"],
    ["--swi-border", "#D6DFEC"],
    ["--swi-border-strong", "#B9C6DA"],
    ["--swi-ink", "#16233F"],
    ["--swi-ink-muted", "#51607A"],
    ["--swi-primary", "#1F3B8A"],
    ["--swi-primary-hover", "#2D4FA8"],
    ["--swi-primary-fg", "#FFFFFF"],
    ["--swi-accent", "#FFC53D"],
    ["--swi-accent-border", "#E0A100"],
    ["--swi-accent-tint", "#FFF8DF"],
    ["--swi-accent-soft", "#FFF1C9"],
    ["--swi-accent-ink", "#6B4700"],
    ["--swi-success", "#17734A"],
    ["--swi-success-tint", "#E3F4EA"],
    ["--swi-warning-ink", "#8A5A00"],
    ["--swi-radius-card", "20px"],
    ["--swi-radius-field", "14px"],
    ["--swi-radius-tile", "12px"],
    ["--swi-radius-chip", "8px"],
    ["--swi-radius-pill", "999px"],
    ["--swi-touch", "44px"],
    ["--swi-touch-read", "72px"],
  ])("%s is %s", (name, value) => {
    expect(tokens[name]).toBe(value);
  });

  it("headings are Baloo 2 and body text is Nunito", () => {
    expect(tokens["--swi-font-display"]).toMatch(/^var\(--font-baloo\), "Baloo 2"/);
    expect(tokens["--swi-font-body"]).toMatch(/^var\(--font-nunito\), "Nunito"/);
  });

  it("has a danger colour, which the mock does not give", () => {
    expect(tokens["--swi-danger"]).toMatch(/^#[0-9A-F]{6}$/);
  });
});

// UI-SPEC.md: text contrast at least 4.5:1.
describe("text on its background is at least 4.5:1", () => {
  it.each([
    ["--swi-ink", "--swi-ground"],
    ["--swi-ink", "--swi-surface"],
    ["--swi-ink", "--swi-track"],
    ["--swi-ink-muted", "--swi-ground"],
    ["--swi-ink-muted", "--swi-surface"],
    ["--swi-primary-fg", "--swi-primary"],
    ["--swi-primary-fg", "--swi-primary-hover"],
    ["--swi-primary", "--swi-surface"],
    ["--swi-primary", "--swi-ground"],
    ["--swi-ink", "--swi-accent"],
    ["--swi-ink", "--swi-accent-tint"],
    ["--swi-accent-ink", "--swi-accent-soft"],
    ["--swi-success", "--swi-success-tint"],
    ["--swi-warning-ink", "--swi-surface"],
    ["--swi-warning-ink", "--swi-accent-tint"],
    ["--swi-danger", "--swi-surface"],
    ["--swi-danger", "--swi-ground"],
    ["--swi-primary-fg", "--swi-danger"],
  ])("%s on %s", (text, background) => {
    expect(contrast(tokens[text] ?? "", tokens[background] ?? "")).toBeGreaterThanOrEqual(4.5);
  });

  it("measures contrast as WCAG does", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrast("#FFFFFF", "#FFFFFF")).toBe(1);
    expect(contrast("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
  });
});

describe("the shadcn roles read the swi tokens", () => {
  it.each([
    ["--background", "var(--swi-ground)"],
    ["--foreground", "var(--swi-ink)"],
    ["--primary", "var(--swi-primary)"],
    ["--primary-foreground", "var(--swi-primary-fg)"],
    ["--muted-foreground", "var(--swi-ink-muted)"],
    ["--border", "var(--swi-border)"],
    ["--ring", "var(--swi-primary)"],
    ["--destructive", "var(--swi-danger)"],
  ])("%s is %s", (role, value) => {
    expect(tokens[role]).toBe(value);
  });
});
