/**
 * The key that does what a control does, shown on the control: "Next →", "Close Esc". Hidden
 * from assistive technology (the control says its shortcut with `aria-keyshortcuts`) and on
 * touch-only screens, which have no keys.
 */
export function KeyCap({ children }: { children: string }) {
  return (
    <kbd className="key-cap" aria-hidden="true">
      {children}
    </kbd>
  );
}
