// Refreshes src/content/pinned.json with the profile's pinned repositories.
//
//   GITHUB_TOKEN=$(gh auth token) npm run pinned
//
// GitHub's GraphQL API needs a token even for public data; any token works, with no scopes.
// The token is read from the environment and never written anywhere. If the request or the
// response is wrong the script exits with an error and leaves the file as it was.
import { writeFileSync } from 'node:fs';
import { PINNED_QUERY, parsePinned } from '../src/core/pinned.ts';

const LOGIN = 'nwangemann';
const OUT = new URL('../src/content/pinned.json', import.meta.url);

const token = process.env['GITHUB_TOKEN'];
if (!token) {
  console.error('Set GITHUB_TOKEN, for example: GITHUB_TOKEN=$(gh auth token) npm run pinned');
  process.exit(1);
}

const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
    'user-agent': 'circuit-pinned-refresh',
  },
  body: JSON.stringify({ query: PINNED_QUERY, variables: { login: LOGIN } }),
});
if (!response.ok) {
  console.error(`GitHub answered ${response.status} ${response.statusText}`);
  process.exit(1);
}

const repos = parsePinned(await response.json());
writeFileSync(OUT, `${JSON.stringify(repos, null, 2)}\n`);
console.log(`Wrote ${repos.length} pinned repositories: ${repos.map((r) => r.name).join(', ')}`);
