import { Component, type ReactNode } from 'react';

/**
 * Catches a scene that cannot start (no WebGL, a context lost at start-up, a chunk that failed
 * to load), renders nothing in its place and tells the page (`onFail`), which keeps the plain
 * resume up. Without it React would unmount the page.
 *
 * A context lost later, while the scene runs, is not an error: the page hides the scene and
 * shows the resume until the context comes back (`App.tsx`).
 */
export class SceneBoundary extends Component<
  { children: ReactNode; onFail: () => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(): void {
    this.props.onFail();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
