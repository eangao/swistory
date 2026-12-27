"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { Alert } from "@swistory/ui/components/alert";
import { Button } from "@swistory/ui/components/button";
import { cn } from "@swistory/ui/lib/utils";
import { Spinner } from "@/components/create/spinner";
import { downloadAddress, type Part } from "@/lib/downloads";
import { useKeepsFocus } from "./use-keeps-focus";

const FAILED = "The download could not be made. Try again.";
const SIGN_IN = "Please sign in again.";
const GETTING = "Getting it ready...";
/** A browser reads the file from its address after the press, so the address is kept for a while. */
const ADDRESS_MS = 60_000;

// One download at a time on a screen: which button has it, known to every button.
let holder: symbol | null = null;
const listeners = new Set<() => void>();
function hold(next: symbol | null) {
  holder = next;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
const read = () => holder;
const readOnServer = () => null;

/** The name the server gave the file. */
function nameOf(response: Response): string {
  const header = response.headers.get("content-disposition") ?? "";
  const whole = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  return whole ? decodeURIComponent(whole) : (/filename="([^"]*)"/.exec(header)?.[1] ?? "");
}

function save(file: Blob, name: string) {
  const address = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), ADDRESS_MS);
}

/** Fetches the file and saves it. Gives what to say when there is none, or null. */
async function download(address: string, signal: AbortSignal): Promise<string | null> {
  try {
    const response = await fetch(address, { signal, cache: "no-store" });
    // With no session the answer is the sign in page, and no file.
    const isPage = response.headers.get("content-type")?.includes("text/html");
    if (response.redirected || (response.ok && isPage)) return SIGN_IN;
    if (!response.ok) {
      const { message } = (await response.json()) as { message?: unknown };
      return typeof message === "string" ? message : FAILED;
    }
    const file = await response.blob();
    if (!signal.aborted) save(file, nameOf(response));
    return null;
  } catch {
    return FAILED;
  }
}

/** A download, fetched by the page so the button knows when it is over. */
export function DownloadButton({
  bookId,
  part,
  children,
  disabled = false,
  className,
  ...look
}: {
  bookId: string;
  part: Part;
  children: ReactNode;
  disabled?: boolean;
} & Pick<ComponentProps<typeof Button>, "variant" | "size" | "className">) {
  const [own] = useState(() => Symbol("download"));
  const busy = useSyncExternalStore(subscribe, read, readOnServer);
  const working = busy === own;
  const [trouble, setTrouble] = useState<string | null>(null);
  // Another download has started, and what was said here is over.
  if (trouble !== null && busy !== null && !working) setTrouble(null);
  const request = useRef<AbortController | null>(null);
  const keepsFocus = useKeepsFocus(working);

  // Left the page: whatever still comes is not saved, and the other buttons are free.
  useEffect(
    () => () => {
      request.current?.abort();
      if (holder === own) hold(null);
    },
    [own],
  );

  async function press() {
    if (holder) return;
    hold(own);
    setTrouble(null);
    const controller = new AbortController();
    request.current = controller;
    const words = await download(downloadAddress(bookId, part), controller.signal);
    if (controller.signal.aborted) return;
    setTrouble(words);
    hold(null);
  }

  return (
    <div className="flex max-w-full min-w-0 flex-col items-start gap-1.5">
      <Button
        {...look}
        disabled={disabled || busy !== null}
        {...keepsFocus}
        onClick={press}
        className={cn("max-w-full py-2 leading-tight text-balance whitespace-normal data-disabled:opacity-50", className)}
      >
        {working && <Spinner />}
        {working ? GETTING : children}
      </Button>
      {/* Always there, so a screen reader hears what is put into it. */}
      <p role="status" className="sr-only">
        {working ? GETTING : null}
      </p>
      {trouble && <Alert>{trouble}</Alert>}
    </div>
  );
}
