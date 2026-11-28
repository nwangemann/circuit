import { describe, expect, it } from 'vitest';
import { initials } from './monogram.ts';

describe('initials', () => {
  it('takes the first letter of each word', () => {
    expect(initials('Nathan Wangemann')).toBe('NW');
    expect(initials('Ada Mary Lovelace')).toBe('AML');
  });

  it('gives upper case whatever the name uses', () => {
    expect(initials('ada lovelace')).toBe('AL');
  });

  it('ignores spaces at the ends and runs of spaces', () => {
    expect(initials('  Ada   Lovelace ')).toBe('AL');
  });

  it('handles one word and an empty name', () => {
    expect(initials('Ada')).toBe('A');
    expect(initials('')).toBe('');
    expect(initials('   ')).toBe('');
  });

  it('keeps an accented first letter whole', () => {
    expect(initials('émile zola')).toBe('ÉZ');
  });
});
