import type { ProjectRepo } from '../content/types.ts';

/**
 * The GitHub GraphQL request for the facts of the named repositories of one owner. Each name is
 * a field of its own (`r0`, `r1`, ...), so the answer says which repository is which.
 */
export function reposRequest(owner: string, names: readonly string[]) {
  const params = names.map((_, i) => `, $n${i}: String!`).join('');
  const fields = names.map(
    (_, i) => `  r${i}: repository(owner: $owner, name: $n${i}) { ...facts }`,
  );
  return {
    query: `query ($owner: String!${params}) {
${fields.join('\n')}
}
fragment facts on Repository {
  name
  description
  url
  homepageUrl
  primaryLanguage { name }
  repositoryTopics(first: 8) { nodes { topic { name } } }
}`,
    variables: { owner, ...Object.fromEntries(names.map((name, i) => [`n${i}`, name])) },
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Only GitHub repository pages and https demo pages are kept; anything else becomes null. */
const httpsUrl = (v: unknown): string | null => {
  const s = text(v);
  if (!s) return null;
  try {
    return new URL(s).protocol === 'https:' ? s : null;
  } catch {
    return null;
  }
};

/**
 * Turns the answer to `reposRequest` into the list stored in `repositories.json`: the same
 * names in the same order, with fresh facts. Throws with a readable message if the answer is
 * not the expected shape or a repository is missing or renamed, so a failed refresh never
 * overwrites good data or shortens the list.
 */
export function parseRepos(response: unknown, names: readonly string[]): ProjectRepo[] {
  const data = isRecord(response) ? response['data'] : null;
  if (!isRecord(data)) throw new Error('Repositories: unexpected response shape');
  if (names.length === 0) throw new Error('Repositories: none listed');

  return names.map((name, i) => {
    const node = data[`r${i}`];
    const url = isRecord(node) ? httpsUrl(node['url']) : null;
    if (!isRecord(node) || !url) throw new Error(`Repositories: ${name} not found`);
    const found = text(node['name']);
    if (found !== name) throw new Error(`Repositories: ${name} is now called ${found}`);
    const language = isRecord(node['primaryLanguage'])
      ? text(node['primaryLanguage']['name'])
      : null;
    const topicNodes = isRecord(node['repositoryTopics']) ? node['repositoryTopics']['nodes'] : [];
    const topics: string[] = [];
    if (Array.isArray(topicNodes)) {
      for (const t of topicNodes) {
        const topic = isRecord(t) && isRecord(t['topic']) ? text(t['topic']['name']) : null;
        if (topic) topics.push(topic);
      }
    }
    return {
      name,
      description: text(node['description']) ?? '',
      url,
      homepage: httpsUrl(node['homepageUrl']),
      language,
      topics,
    };
  });
}
