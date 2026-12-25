import { isInAppBrowser } from "./in-app-browser";

const ANDROID = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko)";

describe("isInAppBrowser", () => {
  it.each([
    "FBAN/FBIOS",
    "FB_IAB/FB4A",
    "[FBAV/450.0]",
    "Messenger",
    "Instagram 300.0",
    "musical_ly_33",
    "BytedanceWebview/d8a21c6",
    "TikTok 33.0",
    "Line/13.0.0",
  ])("knows %s", (mark) => {
    expect(isInAppBrowser(`${ANDROID} ${mark}`)).toBe(true);
  });

  it.each([
    `${ANDROID} Chrome/130.0 Mobile Safari/537.36`,
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    `${ANDROID} Outline/1.0`,
    "",
    null,
  ])("leaves %j alone", (userAgent) => {
    expect(isInAppBrowser(userAgent)).toBe(false);
  });
});
