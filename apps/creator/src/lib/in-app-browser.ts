// Google refuses to sign anybody in from a browser built into another app.
const IN_APP = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|musical_ly|BytedanceWebview|TikTok|\bLine\//;

export function isInAppBrowser(userAgent: string | null): boolean {
  return userAgent !== null && IN_APP.test(userAgent);
}
