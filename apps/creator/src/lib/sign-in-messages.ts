export const SIGN_IN_ERRORS = {
  invalid_email: "Enter a valid email address.",
  captcha_failed: "We could not check that you are human. Try again.",
  rate_limited: "Too many tries. Wait a minute and try again.",
  send_failed: "We could not send the email. Please try again.",
  code_invalid: "That code is wrong or has expired.",
  google_cancelled: "Google sign in was cancelled.",
  google_failed: "Google sign in did not work. Try again or use an email code.",
};

export type SignInErrorCode = keyof typeof SIGN_IN_ERRORS;

export const SIGN_IN_NOTICES = {
  account_deleted: "Your account and your books have been deleted.",
  account_missing: "We could not load your account, so we signed you out. Sign in again.",
};
