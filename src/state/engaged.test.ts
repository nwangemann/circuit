import { beforeEach, expect, test, vi } from 'vitest';
import { isEngaged, note, resetEngaged, subscribeEngaged } from './engaged.ts';

beforeEach(resetEngaged);

test('a nudge of the page or an empty selection is not use; a scroll or selected text is', () => {
  note('scroll', 5);
  note('select', 0);
  expect(isEngaged()).toBe(false);
  note('scroll', 40);
  expect(isEngaged()).toBe(true);
  resetEngaged();
  note('select', 12);
  expect(isEngaged()).toBe(true);
});

test('a key or a move of focus is use, it is told once, and it stays', () => {
  const told = vi.fn();
  const stop = subscribeEngaged(told);
  note('key');
  note('focus');
  note('scroll', 0);
  expect(isEngaged()).toBe(true);
  expect(told).toHaveBeenCalledTimes(1);
  stop();
});
