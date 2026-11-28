import { describe, expect, it } from 'vitest';
import { parsePinned } from './pinned.ts';

const wrap = (nodes: unknown) => ({ data: { user: { pinnedItems: { nodes } } } });

describe('parsePinned', () => {
  it('reads name, links, language and topics', () => {
    const repos = parsePinned(
      wrap([
        {
          name: 'solar',
          description: ' A walkable solar system ',
          url: 'https://github.com/nwangemann/solar',
          homepageUrl: 'https://nwangemann.github.io/solar/',
          primaryLanguage: { name: 'TypeScript' },
          repositoryTopics: { nodes: [{ topic: { name: 'threejs' } }, { topic: null }] },
        },
      ]),
    );
    expect(repos).toEqual([
      {
        name: 'solar',
        description: 'A walkable solar system',
        url: 'https://github.com/nwangemann/solar',
        homepage: 'https://nwangemann.github.io/solar/',
        language: 'TypeScript',
        topics: ['threejs'],
      },
    ]);
  });

  it('tolerates missing optional fields and drops unsafe links', () => {
    const [repo] = parsePinned(
      wrap([
        {
          name: 'x',
          description: null,
          url: 'https://github.com/a/x',
          homepageUrl: 'javascript:alert(1)',
          primaryLanguage: null,
        },
      ]),
    );
    expect(repo).toEqual({
      name: 'x',
      description: '',
      url: 'https://github.com/a/x',
      homepage: null,
      language: null,
      topics: [],
    });
  });

  it('skips nodes without a name or link, and keeps at most six', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({
      name: `r${i}`,
      url: `https://github.com/a/r${i}`,
    }));
    expect(parsePinned(wrap([{}, null, ...many]))).toHaveLength(6);
  });

  it('throws instead of returning an empty list', () => {
    expect(() => parsePinned(wrap([]))).toThrow(/none found/);
    expect(() => parsePinned({ errors: [{ message: 'Bad credentials' }] })).toThrow(/unexpected/);
  });
});
