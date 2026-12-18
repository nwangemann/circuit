import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentPreview, setPreview, subscribePreview } from './preview.ts';

describe('preview', () => {
  afterEach(() => setPreview(null));

  it('starts with nothing previewed', () => {
    expect(currentPreview()).toBeNull();
  });

  it('holds the destination pointed at, and clears', () => {
    setPreview('projects');
    expect(currentPreview()).toBe('projects');
    setPreview(null);
    expect(currentPreview()).toBeNull();
  });

  it('notifies only on a change, and stops after unsubscribing', () => {
    const heard = vi.fn();
    const stop = subscribePreview(heard);
    setPreview('career');
    setPreview('career');
    setPreview('contact');
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    setPreview('drive');
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
