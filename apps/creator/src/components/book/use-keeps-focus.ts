import { useState } from "react";

/**
 * For a button that can go off under the grown-up's focus: a browser drops focus from a disabled
 * button. While it has focus, or is working, it stays focusable. Spread onto a `Button`.
 */
export function useKeepsFocus(working: boolean) {
  const [isFocused, setIsFocused] = useState(false);
  return {
    focusableWhenDisabled: working || isFocused,
    onFocus: () => setIsFocused(true),
    onBlur: () => setIsFocused(false),
  };
}
