import type { PinnedRepo } from '../content/types.ts';

/** The GitHub GraphQL query for a user's pinned repositories. `$login` is the user name. */
export const PINNED_QUERY = `query ($login: String!) {
  user(login: $login) {
    pinnedItems(first: 6, types: REPOSITORY) {
      nodes {
        ... on Repository {
          name
          description
          url
          homepageUrl
          primaryLanguage { name }
          repositoryTopics(first: 8) { nodes { topic { name } } }
        }
      }
    }
  }
}`;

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
 * Turns the GraphQL response for `PINNED_QUERY` into the list stored in `pinned.json`.
 * Throws with a readable message if the response is not the expected shape, so a failed
 * refresh never overwrites good data with an empty list.
 */
export function parsePinned(response: unknown): PinnedRepo[] {
  const data = isRecord(response) ? response['data'] : null;
  const user = isRecord(data) ? data['user'] : null;
  const pinned = isRecord(user) ? user['pinnedItems'] : null;
  const nodes = isRecord(pinned) ? pinned['nodes'] : null;
  if (!Array.isArray(nodes)) throw new Error('Pinned repositories: unexpected response shape');

  const repos: PinnedRepo[] = [];
  for (const node of nodes) {
    if (!isRecord(node)) continue;
    const name = text(node['name']);
    const url = httpsUrl(node['url']);
    if (!name || !url) continue;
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
    repos.push({
      name,
      description: text(node['description']) ?? '',
      url,
      homepage: httpsUrl(node['homepageUrl']),
      language,
      topics,
    });
  }
  if (repos.length === 0) throw new Error('Pinned repositories: none found');
  return repos.slice(0, 6);
}
