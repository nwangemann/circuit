import { Component, useSyncExternalStore, type ReactNode } from 'react';
import { sceneVisibility, subscribeVisibility } from '../state/visibility.ts';

/**
 * Catches a scene that cannot start (no WebGL, a context lost at start-up, a chunk that failed
 * to load) and shows `fallback` in its place, so the page still gives the whole resume.
 * Without it React would unmount the page.
 *
 * A context lost later, while the scene runs, is not an error: the scene stays mounted but
 * hidden, so its canvas can hear the context come back, and `fallback` shows meanwhile.
 */
export class SceneBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render() {
    if (this.state.failed) return this.props.fallback;
    return (
      <WhileContextLost fallback={this.props.fallback}>{this.props.children}</WhileContextLost>
    );
  }
}

/** Hides `children` and shows `fallback` while the WebGL context is lost. */
function WhileContextLost({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const { contextLost } = useSyncExternalStore(subscribeVisibility, sceneVisibility);
  return (
    <>
      {/* The same element either way, so hiding never remounts the scene. */}
      <div className="scene-layer" hidden={contextLost}>
        {children}
      </div>
      {contextLost && fallback}
    </>
  );
}
