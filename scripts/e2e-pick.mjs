// Runs only the browser tests a change can affect (`npm run test:changed`).
//
//   npm run test:changed                 # uncommitted changes (staged, unstaged, new files)
//   npm run test:changed -- --base v0.3.0  # everything since a ref, plus uncommitted changes
//   npm run test:changed -- --dry        # print the choice, run nothing
//
// A change that cannot reach the built page (docs, dev notes, unit tests) runs nothing. Anything
// else runs the smoke set (the plain page, the page without JavaScript, the fallback without
// WebGL, and the scene starting without errors) plus the specs its paths point to below. A
// change to the build itself (dependencies, Vite or Playwright config, the build's own plugins)
// runs everything.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const baseAt = args.indexOf('--base');
const base = baseAt >= 0 ? args[baseAt + 1] : undefined;

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).split('\n').filter(Boolean);

export const SMOKE = ['smoke', 'nojs', 'fallback'];

/** Paths that change the build as a whole, its own plugins included: run every spec. */
const EVERYTHING =
  /^(package(-lock)?\.json|vite\.config\.ts|playwright\.config\.ts|tsconfig.*\.json|scripts\/(prerender|glsl-strip|three-catalogue|three-shaders)\.ts)$/;

/** Paths that never reach the page (the build's plugins in `scripts/` are caught by EVERYTHING first). */
const NOTHING = /^(docs\/|dev\/|\.claude\/|\.github\/|scripts\/|[^/]+\.md$)|\.test\.ts$/;

/** Path patterns and the specs they point to, beyond the smoke set. First match does not stop. */
export const RULES = [
  [/^e2e\/(\w+)\.spec\.ts$/, (m) => [m[1]]],
  [/^e2e\/contrast\.ts$/, () => ['a11y', 'landing', 'panels', 'phone']],
  [/^src\/content\/|^public\/screenshots\//, () => ['panels', 'screenshots']],
  [
    /^src\/(index\.css|App\.tsx|main\.tsx|prerender\.tsx)$|^index\.html$/,
    () => ['a11y', 'phone', 'print', 'loader'],
  ],
  [
    /^src\/ui\/(Dock|KeyCap|KeyHelp|useKeys|keyFocus|AboutPanel)\.tsx?$/,
    () => ['keys', 'focus', 'a11y'],
  ],
  [
    /^src\/ui\/(Panel|StopPanel|ProjectPanel|Screenshots|TrackMap|Overlay)\.tsx$/,
    () => ['panels', 'phone'],
  ],
  [
    /^src\/ui\/(Landing|TitleBlock)\.tsx$|^src\/core\/overture\.ts$|^src\/state\/(overture|preview)\.ts$/,
    () => ['landing'],
  ],
  [/^src\/ui\/(FocusCard|PlaceButton|arrive)\.tsx?$|^src\/state\/focus\.ts$/, () => ['focus']],
  [/^src\/ui\/ContactCard\.tsx$/, () => ['contact']],
  [/^src\/ui\/(SceneLoader|SceneBoundary|StatusLine)\.tsx$/, () => ['loader', 'lifecycle']],
  [/^src\/ui\/(Resume|World)\.tsx$/, () => ['print', 'panels']],
  [
    /^src\/ui\/(useGestures|DriveHint|Hint)\.tsx?$|^src\/scene\/Joystick\.tsx$|^src\/core\/steering\.ts$/,
    () => ['phone'],
  ],
  [
    /^src\/core\/route\.ts$|^src\/state\/(route|zone|commands|known)\.ts$/,
    () => ['keys', 'drive', 'landing'],
  ],
  [
    /^src\/core\/(car|sim|session)\.ts$|^src\/scene\/(Driver|useKeyboardInput)\.tsx?$/,
    () => ['drive'],
  ],
  [
    /^src\/core\/pace\.ts$|^src\/scene\/OtherCars\.tsx$|^src\/state\/otherCars\.ts$/,
    () => ['other'],
  ],
  [/^src\/scene\/clickable\.ts$/, () => ['click']],
  [
    /^src\/(core|state)\/tour\w*\.ts$|^src\/ui\/TourCard\.tsx$|^src\/core\/hero\.ts$/,
    () => ['lap'],
  ],
  [/^src\/(audio\/|state\/sound\.ts|ui\/SoundToggle\.tsx|core\/sound\.ts)/, () => ['sound']],
  [
    /^src\/scene\/(Scene|PerfProbe|QualityGovernor)\.tsx$|^src\/state\/visibility\.ts$/,
    () => ['lifecycle'],
  ],
  [/^src\/core\/layout\.ts$|^src\/scene\/CameraDirector\.tsx$/, () => ['contact', 'phone']],
];

/** The specs to run for these paths: `null` for none, `'all'` for the whole suite. */
export function pick(paths) {
  const live = paths.filter((p) => !NOTHING.test(p) || EVERYTHING.test(p));
  if (live.length === 0) return null;
  if (live.some((p) => EVERYTHING.test(p))) return 'all';
  const specs = new Set(SMOKE);
  for (const p of live)
    for (const [re, to] of RULES) {
      const m = p.match(re);
      if (m) for (const s of to(m)) specs.add(s);
    }
  return [...specs].filter((s) => existsSync(`e2e/${s}.spec.ts`)).toSorted();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const paths = [
    ...new Set([
      ...git('diff', '--name-only', 'HEAD'),
      ...git('ls-files', '--others', '--exclude-standard'),
      ...(base ? git('diff', '--name-only', `${base}...HEAD`) : []),
    ]),
  ];
  const specs = pick(paths);
  if (specs === null) {
    console.log(`No change that reaches the page (${paths.length} files): no browser tests.`);
    process.exit(0);
  }
  console.log(specs === 'all' ? 'The build changed: every spec.' : `Specs: ${specs.join(', ')}`);
  if (dry) process.exit(0);
  const files = specs === 'all' ? [] : specs.map((s) => `e2e/${s}.spec.ts`);
  const run = spawnSync('npx', ['playwright', 'test', '--trace', 'off', ...files], {
    stdio: 'inherit',
  });
  process.exit(run.status ?? 1);
}
