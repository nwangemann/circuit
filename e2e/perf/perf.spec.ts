/// <reference lib="dom" />
// This spec runs timing code inside the page, so it needs the DOM types the other e2e files avoid.
import { expect, test, type Page } from '@playwright/test';
import { PROJECTS } from '../../src/content/projects.ts';
import { CAREER } from '../../src/content/resume.ts';
import { poseAt, trackLength } from '../../src/core/track.ts';

// `npm run perf`: load and frame-time numbers for the production build (docs/performance.md).
// Not part of `npm run test:e2e`; run it before and after work that could cost load or frame time.

/** Budgets from docs/standards.md, on the "fast connection" profile. */
const RESUME_PAINT_BUDGET_MS = 1000;
const SCENE_DRAWN_BUDGET_MS = 2000;
/** Frame work, GPU included: it must leave most of a 60 Hz frame (16.7 ms) free. */
const FRAME_WORK_BUDGET_MS = 8;
/** `TIER=high|medium|low` measures that tier; without it, the tier the machine picks for itself. */
const TIER = process.env.TIER ?? '';
const TIER_QUERY = TIER ? `tier=${TIER}` : '';
/** `QUERY=<query>` (a test hook such as `tier=low`) is added to every address too. */
const EXTRA_QUERY = process.env.QUERY ?? '';
/**
 * `CARS=on` measures with the four AI cars, which an automated browser leaves out: it hides
 * `navigator.webdriver` before the page loads.
 */
const CARS = process.env.CARS === 'on';
/** Per tier: both pictures of the scene (the mirror's too) count on the lit tiers. */
const DRAW_CALL_BUDGET: Record<string, number> = { high: 280, medium: 280, low: 150 };
/** The budget of the tier the page is drawing, whoever chose it. */
async function drawCallBudget(page: Page): Promise<number> {
  const tier = (await page.locator('#scene').getAttribute('data-tier')) ?? '';
  const budget = DRAW_CALL_BUDGET[tier];
  if (budget === undefined) throw new Error(`The scene names no known tier: "${tier}"`);
  return budget;
}
/** An address with the tier's parameters added to its query. */
const url = (query: string, hash = '') =>
  `/?${[query, TIER_QUERY, EXTRA_QUERY].filter(Boolean).join('&')}${hash}`;
/** Cold-cache loads per run; the report gives each and the medians. */
const RUNS = 3;
/** Fast connection: 20 Mbps down, 5 Mbps up, 40 ms round trip. Held to the budget. */
const FAST = { latency: 40, downloadThroughput: (20e6 / 8) | 0, uploadThroughput: (5e6 / 8) | 0 };
/** Slow connection, Lighthouse's mobile profile. Reported only. */
const SLOW = {
  latency: 150,
  downloadThroughput: (1.6e6 / 8) | 0,
  uploadThroughput: (750e3 / 8) | 0,
};

const ROUTES = [
  '#/drive',
  '#/career',
  ...CAREER.map((s) => `#/career/${s.id}`),
  '#/projects',
  ...PROJECTS.map((p) => `#/projects/${p.name}`),
  '#/contact',
];

interface LoadNumbers {
  resumePainted: number;
  sceneChunkEnd: number;
  sceneDrawn: number;
}

// Wraps requestAnimationFrame so each frame's work, GPU included (`gl.finish`), can be timed on
// demand, and counts draw calls per timed frame.
const INIT = () => {
  const w = window as unknown as Record<string, unknown>;
  w.perfFrames = null;
  w.perfCalls = null;
  let hooked: WebGL2RenderingContext | null = null;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) =>
    raf((t) => {
      const frames = w.perfFrames as number[] | null;
      if (!frames) return cb(t);
      const gl = document.querySelector('canvas')?.getContext('webgl2') ?? null;
      if (gl && gl !== hooked) {
        hooked = gl;
        for (const name of [
          'drawElements',
          'drawArrays',
          'drawElementsInstanced',
          'drawArraysInstanced',
        ] as const) {
          const original = gl[name].bind(gl) as (...a: unknown[]) => void;
          (gl as unknown as Record<string, unknown>)[name] = (...a: unknown[]) => {
            (w.perfCallCount as number) += 1;
            original(...a);
          };
        }
      }
      w.perfCallCount = 0;
      const start = performance.now();
      cb(t);
      gl?.finish();
      const took = performance.now() - start;
      // Only the frames that drew: other animation-frame callbacks on the page (the mini-map's
      // dot) are not frames of the scene and would pull the numbers down.
      if ((w.perfCallCount as number) === 0) return;
      frames.push(took);
      (w.perfCalls as number[]).push(w.perfCallCount as number);
    });
};

/** Hides `navigator.webdriver`, so the page puts its AI cars in as for a visitor. */
const SHOW_CARS = () => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false });
};

/** The timing hooks, and the AI cars with `CARS=on`, before the page loads. */
async function init(page: Page) {
  await page.addInitScript(INIT);
  if (CARS) await page.addInitScript(SHOW_CARS);
}

async function loadNumbers(page: Page): Promise<LoadNumbers> {
  await page.locator('.world.ready').waitFor({ state: 'attached', timeout: 60_000 });
  return page.evaluate(() => {
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const scene = entries.find((e) => /\/Scene-[^/]+\.js$/.test(e.name));
    const paint = performance.getEntriesByName('first-contentful-paint')[0];
    const drawn = performance.getEntriesByName('circuit:scene-drawn')[0];
    return {
      resumePainted: Math.round(paint?.startTime ?? 0),
      sceneChunkEnd: Math.round(scene?.responseEnd ?? 0),
      sceneDrawn: Math.round(drawn?.startTime ?? 0),
    };
  });
}

const quantile = (sorted: number[], q: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
const median = (values: number[]) =>
  quantile(
    values.toSorted((a, b) => a - b),
    0.5,
  );

async function measureLoad(page: Page, network: typeof FAST, label: string) {
  // A fresh browser also starts its GPU process on the first WebGL page, which a visitor's
  // running browser has already done. Pay that on a blank page first.
  await page.goto('about:blank');
  await page.evaluate(() => document.createElement('canvas').getContext('webgl2')?.finish());
  const client = await page.context().newCDPSession(page);
  await client.send('Network.enable');
  await client.send('Network.setCacheDisabled', { cacheDisabled: true });
  await client.send('Network.emulateNetworkConditions', { offline: false, ...network });
  const runs: LoadNumbers[] = [];
  for (let i = 0; i < RUNS; i++) {
    await page.goto(url(''));
    runs.push(await loadNumbers(page));
  }
  const result = {
    medianResumePainted: median(runs.map((r) => r.resumePainted)),
    medianSceneDrawn: median(runs.map((r) => r.sceneDrawn)),
    runs,
  };
  console.log(`${label} ${JSON.stringify(result)}`);
  return result;
}

/** Starts timing frames, runs `act`, and returns the frame-work and draw-call numbers. */
async function timeFrames(page: Page, label: string, act: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    w.perfFrames = [];
    w.perfCalls = [];
  });
  await act();
  const { frames, calls } = await page.evaluate(() => {
    const w = window as unknown as { perfFrames: number[]; perfCalls: number[] };
    const out = { frames: w.perfFrames, calls: w.perfCalls };
    (window as unknown as Record<string, unknown>).perfFrames = null;
    return out;
  });
  const sorted = frames.toSorted((a, b) => a - b);
  const result = {
    frames: sorted.length,
    medianMs: +quantile(sorted, 0.5).toFixed(2),
    p95Ms: +quantile(sorted, 0.95).toFixed(2),
    maxMs: +(sorted.at(-1) ?? 0).toFixed(2),
    drawCalls: Math.max(...calls),
  };
  console.log(`${label} ${JSON.stringify(result)}`);
  expect(result.frames).toBeGreaterThan(30);
  expect(result.p95Ms).toBeLessThan(FRAME_WORK_BUDGET_MS);
  expect(result.drawCalls).toBeLessThanOrEqual(await drawCallBudget(page));
  return result;
}

/** Opens a place with the pixel ratio pinned, and waits for the scene and the camera. */
async function open(page: Page, hash: string) {
  await init(page);
  await page.goto(url('quality=off', hash));
  await page.locator('.world.ready').waitFor({ state: 'attached', timeout: 60_000 });
  await page.waitForTimeout(2500);
}

const goTo = (page: Page, hash: string) =>
  page.evaluate((h) => {
    window.location.hash = h;
  }, hash);

test('load: resume painted and scene drawn', async ({ page }) => {
  const load = await measureLoad(page, FAST, 'perf:load');
  expect(load.medianResumePainted).toBeLessThan(RESUME_PAINT_BUDGET_MS);
  expect(load.medianSceneDrawn).toBeLessThan(SCENE_DRAWN_BUDGET_MS);
});

test('load on a slow connection', async ({ page }) => {
  test.setTimeout(240_000);
  const load = await measureLoad(page, SLOW, 'perf:load-slow');
  expect(load.medianSceneDrawn).toBeGreaterThan(0);
});

test('frame work and draw calls at every station', async ({ page }) => {
  test.setTimeout(300_000);
  await open(page, '#/drive');
  for (const hash of ROUTES) {
    await goTo(page, hash);
    await page.waitForTimeout(2500);
    await timeFrames(page, `perf:station ${hash}`, () => page.waitForTimeout(1500));
  }
});

test('frame work during moves', async ({ page }) => {
  await open(page, '#/drive');
  const last = CAREER[CAREER.length - 1]!.id;
  // From the first view to a stop: the camera swings in to the garage's station.
  await timeFrames(page, 'perf:move Drive to last stop', async () => {
    await goTo(page, `#/career/${last}`);
    await page.waitForTimeout(3000);
  });
  await timeFrames(page, 'perf:move between stops', async () => {
    await goTo(page, `#/career/${CAREER[0]!.id}`);
    await page.waitForTimeout(2500);
  });
  // Far moves: the car is placed and the camera travels across the circuit.
  await timeFrames(page, 'perf:move to the projects overview', async () => {
    await goTo(page, '#/projects');
    await page.waitForTimeout(3000);
  });
  await timeFrames(page, 'perf:move from bay to bay', async () => {
    await goTo(page, `#/projects/${PROJECTS[0]!.name}`);
    await page.waitForTimeout(2000);
    await goTo(page, `#/projects/${PROJECTS[3]!.name}`);
    await page.waitForTimeout(2500);
  });
  await timeFrames(page, 'perf:move to contact', async () => {
    await goTo(page, '#/contact');
    await page.waitForTimeout(3000);
  });
  await timeFrames(page, 'perf:move to Drive, to the chase camera', async () => {
    await goTo(page, '#/drive');
    await page.waitForTimeout(3500);
  });
});

/** The center line every 5 m, for the page's driver to follow. */
const WAYPOINTS = Array.from({ length: Math.floor(trackLength / 5) }, (_, i) => {
  const p = poseAt(i * 5, { x: 0, z: 0, heading: 0 });
  return [p.x, p.z] as const;
});

// Drives the car round the lap from inside the page: steers toward a point 15 m ahead on the
// center line with key events, as a visitor's keys would. It runs on a timer, not on animation
// frames, so it adds nothing to the frames being timed. Resolves with the share of the lap done.
const DRIVE_LAP = (points: readonly (readonly [number, number])[]) =>
  new Promise<number>((resolve) => {
    const car = (window as unknown as { circuitCar: { x: number; z: number; heading: number } })
      .circuitCar;
    const held: Record<string, boolean> = {};
    const set = (code: string, down: boolean) => {
      if (!!held[code] === down) return;
      held[code] = down;
      window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
    };
    const n = points.length;
    let at = 0;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(points[i]![0] - car.x, points[i]![1] - car.z);
      if (d < best) {
        best = d;
        at = i;
      }
    }
    let passed = 0;
    const started = performance.now();
    const timer = setInterval(() => {
      // Move on to the nearest of the next few points.
      for (let k = 1; k <= 6; k++) {
        const here = points[at]!;
        const next = points[(at + 1) % n]!;
        if (
          Math.hypot(next[0] - car.x, next[1] - car.z) <
          Math.hypot(here[0] - car.x, here[1] - car.z)
        ) {
          at = (at + 1) % n;
          passed += 1;
        } else break;
      }
      const target = points[(at + 3) % n]!;
      const bearing = Math.atan2(target[0] - car.x, target[1] - car.z);
      let off = bearing - car.heading;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      // The heading grows toward +X, and steering left makes it grow.
      set('ArrowLeft', off > 0.06);
      set('ArrowRight', off < -0.06);
      set('ArrowUp', Math.abs(off) < 0.6);
      const done = passed >= n || performance.now() - started > 70_000;
      if (!done) return;
      clearInterval(timer);
      for (const code of Object.keys(held)) set(code, false);
      resolve(passed / n);
    }, 16);
  });

test('frame work during a driven lap', async ({ page }) => {
  test.setTimeout(180_000);
  await init(page);
  await page.goto(url('perf&quality=off', '#/drive'));
  await page.locator('.world.ready').waitFor({ state: 'attached', timeout: 60_000 });
  await page.waitForTimeout(2500);
  let lap = 0;
  await timeFrames(page, 'perf:driven lap', async () => {
    lap = await page.evaluate(DRIVE_LAP, WAYPOINTS);
  });
  console.log(`perf:lap ${JSON.stringify({ share: +lap.toFixed(2) })}`);
  // The numbers above are of a whole lap, driven with the keys.
  expect(lap).toBeGreaterThanOrEqual(1);
  // The lap went over the start line, so the lap timer is running and on screen.
  await expect(page.getByRole('timer', { name: 'Lap time' })).toContainText(/Lap \d:\d\d\.\d/);
});

test('frame work during the arrival', async ({ page }) => {
  await init(page);
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.perfFrames = [];
    w.perfCalls = [];
  });
  await page.goto(url('quality=off', '#/drive'));
  await page.locator('.world.ready').waitFor({ state: 'attached', timeout: 60_000 });
  await page.waitForTimeout(2500);
  const { frames, calls } = await page.evaluate(() => {
    const w = window as unknown as { perfFrames: number[]; perfCalls: number[] };
    return { frames: w.perfFrames, calls: w.perfCalls };
  });
  // The first frames compile shaders and upload geometry: reported, with only the draw calls
  // and the steady part held to the budget.
  const steady = frames.slice(20).toSorted((a, b) => a - b);
  const result = {
    frames: frames.length,
    firstFrameMs: +(frames[0] ?? 0).toFixed(1),
    slowestMs: +Math.max(...frames).toFixed(1),
    p95AfterWarmUpMs: +quantile(steady, 0.95).toFixed(2),
    drawCalls: Math.max(...calls),
  };
  console.log(`perf:arrival ${JSON.stringify(result)}`);
  expect(result.drawCalls).toBeLessThanOrEqual(await drawCallBudget(page));
  expect(result.p95AfterWarmUpMs).toBeLessThan(FRAME_WORK_BUDGET_MS);
});

test('frame work on the landing after the show', async ({ page }) => {
  test.setTimeout(90_000);
  await init(page);
  await page.goto(url('quality=off'));
  await page.locator('.world.ready').waitFor({ state: 'attached', timeout: 60_000 });
  // The show has ended by 15 s; the AI cars, when asked for, are then on the straight in view.
  await page.waitForTimeout(15_000);
  await timeFrames(page, 'perf:landing at 15 s', () => page.waitForTimeout(2000));
});

test('the quality governor keeps full resolution where frames are fast', async ({ page }) => {
  await page.goto(url('perf', '#/drive'));
  await page.locator('.world.ready').waitFor({ state: 'attached', timeout: 60_000 });
  // Past the warm-up, several one-second windows, with a move among them.
  await page.waitForTimeout(3000);
  await goTo(page, '#/projects');
  await page.waitForTimeout(3000);
  const dpr = Number(await page.locator('output.perf').getAttribute('data-dpr'));
  const device = await page.evaluate(() => Math.min(2, window.devicePixelRatio));
  console.log(`perf:governor ${JSON.stringify({ dpr, device })}`);
  expect(dpr).toBe(device);
});
