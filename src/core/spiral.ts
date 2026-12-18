/**
 * A fractal chain of spirals drawn in lit cubes: one two-armed spiral in the middle, and to
 * each side of it a smaller copy that winds the other way and takes up where its arm ends,
 * then a smaller one again, on and on until a spiral is too small to draw. The chain runs
 * across to a given half-width and then turns down, so it can follow a portal's lintel and
 * legs. Each spiral is drawn on its own square grid, as many cells across whatever its size, so
 * the figure is made of blocks like the name sign's and a small spiral is the large one again
 * in smaller blocks. Pure maths; `scene/Gates.tsx` draws the cubes.
 */

export interface SpiralSetup {
  /** The middle spiral's radius, metres. */
  radius: number;
  /** Each spiral's radius as a share of the one before it. */
  shrink: number;
  /** Metres left between two spirals. */
  gap: number;
  /** How many times each arm winds, and where it starts as a share of the spiral's radius. */
  turns: number;
  inner: number;
  /** The chain runs sideways while a spiral fits inside this half-width, then turns down. */
  halfWidth: number;
  /** Where the spirals going down have their middles: metres from the centre line. */
  legX: number;
  /** The chain stops at this depth below the middle spiral's centre. */
  drop: number;
  /** Cells of its own grid in a spiral's radius, and a cube's side as a share of a cell. */
  grid: number;
  fill: number;
  /** A spiral with a radius under this, metres, is left out, and the chain ends before it. */
  least: number;
}

/** One spiral of the chain: its middle from the first one's, its radius, and its place in the chain. */
export interface ChainLink {
  x: number;
  y: number;
  radius: number;
  index: number;
}

/** One lit cell: its middle, from the middle spiral's centre. */
export interface SpiralCell {
  x: number;
  y: number;
  /** The cube's side, metres. */
  size: number;
  /** Which spiral of the chain it belongs to: 0 is the middle one. */
  link: number;
  /** 0 on the middle spiral, 1 on the last of the chain. */
  reach: number;
}

/**
 * The spirals of the right-hand half of the chain, the middle one first. The left-hand half is
 * its mirror image.
 */
export function chainLinks(setup: Readonly<SpiralSetup>): ChainLink[] {
  const links: ChainLink[] = [{ x: 0, y: 0, radius: setup.radius, index: 0 }];
  let down = false;
  for (let i = 1; i < 64; i++) {
    const prev = links[i - 1]!;
    const radius = prev.radius * setup.shrink;
    if (radius < setup.least) break;
    const apart = prev.radius + radius + setup.gap;
    let x = prev.x + apart;
    let y = prev.y;
    if (down || x + radius > setup.halfWidth) {
      x = setup.legX;
      const across = x - prev.x;
      y = prev.y - Math.sqrt(Math.max(0, apart * apart - across * across));
      down = true;
    }
    if (y - radius < -setup.drop) break;
    links.push({ x, y, radius, index: i });
  }
  return links;
}

/**
 * Every cell of the chain, both halves, the middle spiral first. Each spiral has two arms that
 * end on opposite sides, toward its neighbours, and winds the other way from the one before.
 */
export function fractalChain(setup: Readonly<SpiralSetup>): SpiralCell[] {
  const links = chainLinks(setup);
  const cells: SpiralCell[] = [];
  const last = Math.max(1, links.length - 1);
  const sweep = setup.turns * 2 * Math.PI;
  const growth = Math.log(1 / setup.inner) / sweep;
  links.forEach((link, i) => {
    const next = links[i + 1] ?? links[i - 1];
    // The arms end toward the next spiral and, opposite, toward the one before.
    const toward = next
      ? Math.atan2((next.y - link.y) * (i + 1 < links.length ? 1 : -1), Math.abs(next.x - link.x))
      : 0;
    const hand = i % 2 === 0 ? 1 : -1;
    const pitch = link.radius / setup.grid;
    const steps = Math.ceil(sweep * setup.grid * 2);
    for (const side of i === 0 ? [1] : [1, -1]) {
      const seen = new Set<string>();
      for (let arm = 0; arm < 2; arm++) {
        for (let s = 0; s <= steps; s++) {
          const t = (s / steps) * sweep;
          const r = link.radius * setup.inner * Math.exp(growth * t);
          const angle = toward + arm * Math.PI - hand * (sweep - t);
          const col = Math.round((Math.cos(angle) * r) / pitch);
          const row = Math.round((Math.sin(angle) * r) / pitch);
          const key = `${col},${row}`;
          if (seen.has(key)) continue;
          seen.add(key);
          cells.push({
            x: side * (link.x + col * pitch),
            y: link.y + row * pitch,
            size: pitch * setup.fill,
            link: i,
            reach: i / last,
          });
        }
      }
    }
  });
  return cells;
}
