"use client";

import { useEffect, useRef } from "react";

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// The narrowest the wide widget can be. A phone's card has less room than this.
const WIDE = 300;

type Turnstile = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      size: "flexible" | "compact";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

function widgetScript(): HTMLScriptElement {
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
  if (existing) return existing;

  const script = document.createElement("script");
  script.src = SCRIPT;
  script.async = true;
  // So that the next visit to the page asks for it again.
  script.addEventListener("error", () => script.remove());
  return document.head.appendChild(script);
}

/** `onToken("")` says there is no token to send, `onLoadError` that none can come. A new `resetKey` asks for a new one. */
export function Captcha({
  siteKey,
  resetKey,
  onToken,
  onLoadError,
}: {
  siteKey: string;
  resetKey: number;
  onToken: (token: string) => void;
  onLoadError: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string>(null);
  const lastReset = useRef(resetKey);
  const report = useRef(onToken);
  const reportLoadError = useRef(onLoadError);

  useEffect(() => {
    report.current = onToken;
    reportLoadError.current = onLoadError;
  }, [onToken, onLoadError]);

  useEffect(() => {
    const render = () => {
      const element = container.current;
      if (!element || !window.turnstile) return;
      widgetId.current = window.turnstile.render(element, {
        sitekey: siteKey,
        size: element.offsetWidth < WIDE ? "compact" : "flexible",
        callback: (token) => report.current(token),
        "expired-callback": () => report.current(""),
        "error-callback": () => report.current(""),
      });
    };

    const fail = () => reportLoadError.current();
    const script = window.turnstile ? null : widgetScript();
    if (script) {
      script.addEventListener("load", render);
      script.addEventListener("error", fail);
    } else render();

    return () => {
      script?.removeEventListener("load", render);
      script?.removeEventListener("error", fail);
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetKey === lastReset.current) return;
    lastReset.current = resetKey;
    report.current("");
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
  }, [resetKey]);

  return <div ref={container} />;
}
