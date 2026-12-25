import { Component, type ReactNode } from "react";

/** Hands `caught` whatever reaches it, to see that a redirect is left for Next. */
export class Boundary extends Component<{ caught: (error: unknown) => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    this.props.caught(error);
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
