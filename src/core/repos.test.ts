import { describe, expect, it } from 'vitest';
import { parseRepos, reposRequest } from './repos.ts';

const repo = (name: string) => ({ name, url: `https://github.com/a/${name}` });

describe('reposRequest', () => {
  it('asks for each repository by name, in order', () => {
    const { query, variables } = reposRequest('someone', ['solar', 'fore']);
    expect(variables).toEqual({ owner: 'someone', n0: 'solar', n1: 'fore' });
    expect(query).toContain('query ($owner: String!, $n0: String!, $n1: String!)');
    expect(query).toContain('r0: repository(owner: $owner, name: $n0)');
    expect(query).toContain('r1: repository(owner: $owner, name: $n1)');
  });
});

describe('parseRepos', () => {
  it('reads name, links, language and topics', () => {
    const repos = parseRepos(
      {
        data: {
          r0: {
            name: 'solar',
            description: ' A walkable solar system ',
            url: 'https://github.com/nwangemann/solar',
            homepageUrl: 'https://nwangemann.github.io/solar/',
            primaryLanguage: { name: 'TypeScript' },
            repositoryTopics: { nodes: [{ topic: { name: 'threejs' } }, { topic: null }] },
          },
        },
      },
      ['solar'],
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
    const [x] = parseRepos(
      {
        data: {
          r0: {
            name: 'x',
            description: null,
            url: 'https://github.com/a/x',
            homepageUrl: 'javascript:alert(1)',
            primaryLanguage: null,
          },
        },
      },
      ['x'],
    );
    expect(x).toEqual({
      name: 'x',
      description: '',
      url: 'https://github.com/a/x',
      homepage: null,
      language: null,
      topics: [],
    });
  });

  it("keeps the list's names and order, and adds nothing", () => {
    const data = { r2: repo('c'), r1: repo('a'), r0: repo('b'), r3: repo('extra') };
    expect(parseRepos({ data }, ['b', 'a', 'c']).map((r) => r.name)).toEqual(['b', 'a', 'c']);
  });

  it('throws when a listed repository is missing or renamed, instead of dropping it', () => {
    const answer = { data: { r0: repo('a'), r1: null }, errors: [{ message: 'Not found' }] };
    expect(() => parseRepos(answer, ['a', 'b'])).toThrow(/b not found/);
    expect(() => parseRepos({ data: { r0: { name: 'a' } } }, ['a'])).toThrow(/a not found/);
    expect(() => parseRepos({ data: { r0: repo('new') } }, ['old'])).toThrow(/now called new/);
  });

  it('throws on an answer of another shape, and on an empty list', () => {
    expect(() => parseRepos({ errors: [{ message: 'Bad credentials' }] }, ['a'])).toThrow(
      /unexpected/,
    );
    expect(() => parseRepos({ data: {} }, [])).toThrow(/none listed/);
  });
});
