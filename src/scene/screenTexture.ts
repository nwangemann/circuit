import { CanvasTexture, SRGBColorSpace } from 'three';
import { SCREENS, SCREEN_ATLAS, type ScreenPart } from '../core/garage.ts';
import { PALETTE } from '../core/palette.ts';
import type { LapChart, ScreensContent } from '../core/screens.ts';
import { SIGN_TEXT } from '../core/signs.ts';

type Ctx = CanvasRenderingContext2D;
type Rect = ScreenPart['atlas'];

const font = (px: number, weight: number = SIGN_TEXT.weight) =>
  `${weight} ${Math.round(px)}px ${SIGN_TEXT.font}`;

const cellOf = (id: ScreenPart['id']): Rect => SCREENS.find((s) => s.id === id)!.atlas;

/** Clears a cell to the panel colour with a thin edge, and clips drawing to it. */
function begin(ctx: Ctx, [x, y, w, h]: Rect): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 6;
  ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
  ctx.textBaseline = 'middle';
}

/** Draws text no wider than `maxWidth`, shrinking the font if it must. */
function fitted(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  maxWidth: number,
  colour: string,
  weight: number = SIGN_TEXT.weight,
): void {
  ctx.font = font(size, weight);
  const width = ctx.measureText(text).width;
  if (width > maxWidth) ctx.font = font((size * maxWidth) / width, weight);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

function heading(ctx: Ctx, text: string, [x, y]: Rect): void {
  ctx.textAlign = 'left';
  fitted(ctx, text, x + 30, y + 44, 34, 400, PALETTE.textMuted, 600);
}

function drawCentre(ctx: Ctx, lines: readonly string[]): void {
  const cell = cellOf('centre');
  const [x, y, w, h] = cell;
  begin(ctx, cell);
  ctx.textAlign = 'center';
  const mid = x + w / 2;
  const max = w - 120;
  if (lines.length === 1) {
    fitted(ctx, lines[0]!, mid, y + h / 2, 150, max, PALETTE.text);
  } else if (lines.length === 2) {
    fitted(ctx, lines[0]!, mid, y + h * 0.36, 120, max, PALETTE.accent);
    fitted(ctx, lines[1]!, mid, y + h * 0.74, 64, max, PALETTE.text, 500);
  } else {
    fitted(ctx, lines[0]!, mid, y + h * 0.27, 104, max, PALETTE.accent);
    fitted(ctx, lines[1]!, mid, y + h * 0.6, 62, max, PALETTE.text);
    fitted(ctx, lines[2]!, mid, y + h * 0.84, 44, max, PALETTE.textMuted, 500);
  }
  ctx.restore();
}

function drawCareer(ctx: Ctx, career: ScreensContent['career']): void {
  const cell = cellOf('career');
  const [x, y, w, h] = cell;
  begin(ctx, cell);
  heading(ctx, career.heading, cell);
  const left = x + 56;
  const right = x + w - 56;
  const lineY = y + h * 0.52;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(left, lineY);
  ctx.lineTo(right, lineY);
  ctx.stroke();
  ctx.textAlign = 'center';
  const n = career.ticks.length;
  career.ticks.forEach((tick, i) => {
    const tx = n > 1 ? left + ((right - left) * i) / (n - 1) : (left + right) / 2;
    ctx.fillStyle = tick.lit ? PALETTE.accent : PALETTE.lampOff;
    ctx.beginPath();
    ctx.arc(tx, lineY, 17, 0, Math.PI * 2);
    ctx.fill();
    // Years alternate above and below the line, so neighbours never touch.
    const ty = lineY + (i % 2 === 0 ? 58 : -58);
    fitted(ctx, tick.year, tx, ty, 34, 120, tick.lit ? PALETTE.text : PALETTE.textMuted, 600);
  });
  ctx.restore();
}

function drawLaps(ctx: Ctx, laps: ScreensContent['laps'], chart: LapChart): void {
  const cell = cellOf('laps');
  const [x, y, w, h] = cell;
  begin(ctx, cell);
  const side = h - 70;
  const ox = x + (w - side) / 2;
  const oy = y + (h - side) / 2;
  ctx.strokeStyle = PALETTE.textMuted;
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < chart.outline.length; i += 2) {
    const px = ox + chart.outline[i]! * side;
    const py = oy + chart.outline[i + 1]! * side;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  for (let i = 0; i < chart.markers.length / 2; i++) {
    ctx.fillStyle = laps.lit[i] ? PALETTE.accent : PALETTE.lampOff;
    ctx.strokeStyle = PALETTE.panel;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(ox + chart.markers[i * 2]! * side, oy + chart.markers[i * 2 + 1]! * side, 15, 0, 7);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawSkills(ctx: Ctx, skills: ScreensContent['skills']): void {
  const cell = cellOf('skills');
  const [x, y, w, h] = cell;
  begin(ctx, cell);
  heading(ctx, skills.heading, cell);
  ctx.textAlign = 'left';
  const top = y + 100;
  const step = (h - 120) / Math.max(skills.names.length, 1);
  skills.names.forEach((name, i) => {
    fitted(ctx, name, x + 30, top + step * i + step / 2 - 8, 34, w - 60, PALETTE.text, 500);
  });
  ctx.restore();
}

function drawProjects(ctx: Ctx, projects: ScreensContent['projects']): void {
  const cell = cellOf('projects');
  const [x, y, w, h] = cell;
  begin(ctx, cell);
  heading(ctx, projects.heading, cell);
  ctx.textAlign = 'left';
  const all = projects.titles.every((t) => t.lit);
  const rows = Math.ceil(projects.titles.length / 2);
  const step = (h - 120) / Math.max(rows, 1);
  projects.titles.forEach((title, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const colour = all ? PALETTE.text : title.lit ? PALETTE.accent : PALETTE.textMuted;
    const tx = x + 30 + col * (w / 2 - 10);
    fitted(ctx, title.text, tx, y + 100 + step * row + step / 2 - 8, 38, w / 2 - 50, colour, 600);
  });
  ctx.restore();
}

export interface ScreenAtlas {
  texture: CanvasTexture;
  /** Redraws all five screens. Call when the route changes. */
  draw(content: ScreensContent): void;
  /** Redraws the skills screen only. */
  drawSkills(content: ScreensContent): void;
}

/**
 * The garage's five screens as one canvas texture (`SCREEN_ATLAS`, cells from `SCREENS`). The
 * content comes from `core/screens.ts`; this only draws it, in the interface's colours and the
 * system font. Redrawn on a route change and when the skills move on, never per frame. The
 * caller disposes the texture.
 */
export function createScreenAtlas(chart: LapChart): ScreenAtlas {
  const canvas = document.createElement('canvas');
  canvas.width = SCREEN_ATLAS.width;
  canvas.height = SCREEN_ATLAS.height;
  const ctx = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return {
    texture,
    draw(content) {
      if (!ctx) return;
      drawCentre(ctx, content.centre);
      drawCareer(ctx, content.career);
      drawLaps(ctx, content.laps, chart);
      drawSkills(ctx, content.skills);
      drawProjects(ctx, content.projects);
      texture.needsUpdate = true;
    },
    drawSkills(content) {
      if (!ctx) return;
      drawSkills(ctx, content.skills);
      texture.needsUpdate = true;
    },
  };
}
