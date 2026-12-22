// Refreshes the facts in src/content/repositories.json (description, links, language, topics)
// from GitHub. Which repositories are listed, and their order, is edited by hand in that file:
// this script never adds, drops or reorders one.
//
//   GITHUB_TOKEN=$(gh auth token) npm run projects:refresh
//   GITHUB_TOKEN=$(gh auth token) npm run projects:refresh -- --dry   # print the result, write nothing
//
// GitHub's GraphQL API needs a token even for public data; any token works, with no scopes.
// The token is read from the environment and never written anywhere. If the request or the
// response is wrong, or a listed repository is not found, the script exits with an error and
// leaves the file as it was.
import { readFileSync, writeFileSync } from 'node:fs';
import type { ProjectRepo } from '../src/content/types.ts';
import { parseRepos, reposRequest } from '../src/core/repos.ts';

const OWNER = 'nwangemann';
const FILE = new URL('../src/content/repositories.json', import.meta.url);
const dry = process.argv.includes('--dry');

const token = process.env['GITHUB_TOKEN'];
if (!token) {
  console.error(
    'Set GITHUB_TOKEN, for example: GITHUB_TOKEN=$(gh auth token) npm run projects:refresh',
  );
  process.exit(1);
}

const before = readFileSync(FILE, 'utf8');
const names = (JSON.parse(before) as ProjectRepo[]).map((r) => r.name);

const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
    'user-agent': 'circuit-projects-refresh',
  },
  body: JSON.stringify(reposRequest(OWNER, names)),
});
if (!response.ok) {
  console.error(`GitHub answered ${response.status} ${response.statusText}`);
  process.exit(1);
}

const after = `${JSON.stringify(parseRepos(await response.json(), names), null, 2)}\n`;
if (dry) console.log(after);
else writeFileSync(FILE, after);
const outcome = after === before ? 'unchanged' : dry ? 'would change' : 'updated';
console.log(`${names.length} repositories, ${outcome}: ${names.join(', ')}`);
