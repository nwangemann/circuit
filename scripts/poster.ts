import type { Plugin } from 'vite';
import { CHASE } from '../src/core/chase.ts';
import { PLACE_AREAS } from '../src/core/layout.ts';
import { OVERTURE } from '../src/core/overture.ts';
import { PALETTE } from '../src/core/palette.ts';
import { TRACK, TRACK_HALF_WIDTH } from '../src/core/track.ts';

/** In `index.html`'s body, before `#root`: where the poster's picture goes. */
export const POSTER = '<!--poster-->';

/**
 * The picture's frame, in its own units. It is as tall as the window and far wider than any
 * window is, and the page fits it by height and crops the sides (`slice`), as a camera with a
 * fixed vertical field of view does: so it lines up with the scene at every window shape.
 */
const WIDTH = 2560;
const HEIGHT = 720;
/** Points of an outline nearer than this to the one before are left out, to keep the page small. */
const MIN_STEP = 6;

type Vec3 = readonly [number, number, number];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => {
  const length = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / length, a[1] / length, a[2] / length];
};

const tenth = (v: number) => Math.round(v * 10) / 10;
const short = (v: number) => String(tenth(v)).replace(/^(-?)0\./, '$1.');

/**
 * A closed outline as SVG path data, without the points that would not show. Each point is
 * written to a tenth of a unit, as its step from the one before, which is short and packs well.
 */
function closed(points: readonly (readonly [number, number])[]): string {
  const kept: [number, number][] = [];
  for (const p of points) {
    const last = kept.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= MIN_STEP) {
      kept.push([tenth(p[0]), tenth(p[1])]);
    }
  }
  const steps = kept
    .slice(1)
    .map((p, i) => `${short(p[0] - kept[i]![0])} ${short(p[1] - kept[i]![1])}`);
  return `M${kept[0]![0]} ${kept[0]![1]}l${steps.join(' ')}z`;
}

/**
 * The poster's picture: the circuit as the opening show's first frame sees it, in outline. The
 * road and the three places are projected through the show's starting camera
 * (`OVERTURE.camera`, at the chase camera's field of view), so when the scene opens over the
 * poster its first frame is the same picture, lit. It is an inline SVG with no script, no
 * style attribute and nothing to fetch. Colours are the palette's.
 */
export function posterArt(): string {
  const eye = OVERTURE.camera.from;
  const forward = unit(sub(OVERTURE.camera.lookFrom, eye));
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const focal = HEIGHT / 2 / Math.tan((CHASE.fovDeg * Math.PI) / 360);
  const project = (x: number, z: number): [number, number] => {
    const d = sub([x, 0, z], eye);
    const depth = dot(d, forward);
    return [WIDTH / 2 + (dot(d, right) / depth) * focal, HEIGHT / 2 - (dot(d, up) / depth) * focal];
  };
  const edge = (side: 1 | -1) => {
    const points: [number, number][] = [];
    for (let i = 0; i < TRACK.count; i++) {
      const j = (i + 1) % TRACK.count;
      const x = TRACK.xz[i * 2]!;
      const z = TRACK.xz[i * 2 + 1]!;
      const [tx, , tz] = unit([TRACK.xz[j * 2]! - x, 0, TRACK.xz[j * 2 + 1]! - z]);
      points.push(project(x - tz * TRACK_HALF_WIDTH * side, z + tx * TRACK_HALF_WIDTH * side));
    }
    return closed(points);
  };
  const pads = PLACE_AREAS.map(({ shape }) => {
    const [x, z, r] =
      shape.kind === 'circle'
        ? [shape.x, shape.z, shape.r]
        : [(shape.minX + shape.maxX) / 2, (shape.minZ + shape.maxZ) / 2, 9];
    const ring: [number, number][] = [];
    for (let a = 0; a < 24; a++) {
      const angle = (a / 24) * Math.PI * 2;
      ring.push(project(x + Math.cos(angle) * r, z + Math.sin(angle) * r));
    }
    return closed(ring);
  });
  const P = PALETTE;
  return (
    `<svg class="poster-art" viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">` +
    '<defs>' +
    `<linearGradient id="poster-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.skyLow}" stop-opacity=".55"/><stop offset=".3" stop-color="${P.skyMid}" stop-opacity=".5"/><stop offset="1" stop-color="${P.skyHigh}"/></linearGradient>` +
    `<radialGradient id="poster-edge" cx=".5" cy=".45" r=".8"><stop offset=".5" stop-color="${P.skyHigh}" stop-opacity="0"/><stop offset="1" stop-color="${P.skyHigh}" stop-opacity=".8"/></radialGradient>` +
    `<linearGradient id="poster-foot" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="${P.panel}" stop-opacity="0"/><stop offset=".85" stop-color="${P.panel}" stop-opacity=".9"/><stop offset="1" stop-color="${P.panel}"/></linearGradient>` +
    '</defs>' +
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${P.skyHigh}"/>` +
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#poster-ground)"/>` +
    pads
      .map(
        (d) =>
          `<path d="${d}" fill="${P.cloudDark}" fill-opacity=".8" stroke="${P.panelEdge}" stroke-opacity=".8"/>`,
      )
      .join('') +
    `<path d="${edge(1)}${edge(-1)}" fill="${P.garageInner}" fill-rule="evenodd" stroke="${P.skyLight}" stroke-opacity=".4" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#poster-edge)"/>` +
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#poster-foot)"/>` +
    '</svg>'
  );
}

/**
 * Puts the poster's picture into the dev server's page, where the build's prerender does not
 * run, so the first view looks the same while developing.
 */
export function posterInDev(): Plugin {
  return {
    name: 'circuit:poster-dev',
    apply: 'serve',
    transformIndexHtml: (html) => html.replace(POSTER, posterArt),
  };
}
