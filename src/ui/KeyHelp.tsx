import { useEffect, useRef, useSyncExternalStore } from 'react';
import { KEY_LIST } from '../core/keyList.ts';
import { helpOpen, setHelpOpen, subscribeHelp } from '../state/help.ts';

const close = () => setHelpOpen(false);

/**
 * The key list: `?` shows or hides it, and `Esc` or its Close button hides it. A small dialog
 * over the scene that takes focus while it is open and gives it back when it closes.
 */
export function KeyHelp() {
  const open = useSyncExternalStore(subscribeHelp, helpOpen);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    heading.current?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="key-help" role="dialog" aria-labelledby="key-help-heading">
      <h2 id="key-help-heading" ref={heading} tabIndex={-1}>
        Keys
      </h2>
      {KEY_LIST.map((group) => (
        <section key={group.heading}>
          <h3>{group.heading}</h3>
          <dl>
            {group.rows.map((row) => (
              <div key={row.does}>
                <dt>
                  {row.keys.map((key) => (
                    <kbd key={key}>{key}</kbd>
                  ))}
                </dt>
                <dd>{row.does}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <button type="button" onClick={close}>
        Close
      </button>
    </div>
  );
}
