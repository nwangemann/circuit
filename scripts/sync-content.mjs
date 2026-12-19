// Copies the resume content and the projects' screenshots from trail, the source (ADR 6).
//
//   npm run content:sync              # from ../trail
//   npm run content:sync -- <folder>  # from a checkout elsewhere (the refresh workflow's)
//
// `src/content` and `public/screenshots` are made the same as the source's: changed and new
// files are copied, files the source no longer has are deleted, and nothing else is touched.
// Prints each change, or that nothing changed.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The folders kept the same as the source's, relative to each project's root. */
export const FOLDERS = ['src/content', 'public/screenshots'];

/** Every file under `dir`, as paths relative to it; none when it does not exist. */
function files(dir) {
  let names;
  try {
    names = readdirSync(dir, { recursive: true });
  } catch {
    return [];
  }
  return names.filter((n) => statSync(join(dir, n)).isFile()).toSorted();
}

/** Whether two files hold the same bytes. */
function same(a, b) {
  try {
    return readFileSync(a).equals(readFileSync(b));
  } catch {
    return false;
  }
}

/**
 * Makes each of `FOLDERS` under `target` the same as under `source`. Returns the changes, each
 * `added`, `changed` or `deleted` with its path relative to the root.
 */
export function sync(source, target) {
  const changes = [];
  for (const folder of FOLDERS) {
    const from = join(source, folder);
    const to = join(target, folder);
    const wanted = files(from);
    if (wanted.length === 0) throw new Error(`Nothing to copy in ${from}`);
    for (const name of wanted) {
      const out = join(to, name);
      if (same(join(from, name), out)) continue;
      const kind = files(to).includes(name) ? 'changed' : 'added';
      mkdirSync(dirname(out), { recursive: true });
      copyFileSync(join(from, name), out);
      changes.push({ kind, path: join(folder, name) });
    }
    const keep = new Set(wanted);
    for (const name of files(to)) {
      if (keep.has(name)) continue;
      rmSync(join(to, name));
      changes.push({ kind: 'deleted', path: join(folder, name) });
    }
  }
  return changes;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const source = process.argv[2] ?? join(root, '..', 'trail');
  const changes = sync(source, root);
  if (changes.length === 0)
    console.log(`Unchanged: the content matches ${relative(root, source)}.`);
  for (const c of changes) console.log(`${c.kind.padEnd(8)}${c.path}`);
}
