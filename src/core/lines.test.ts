import { describe, expect, it } from 'vitest';
import { JUMP_ATS } from './layout.ts';
import { fastLine, FAST_LINE_REACH, LINES, fastLineAt } from './lines.ts';
import { TRACK, trackLength } from './track.ts';

/** The sharpest bend (heading change per metre over ±w samples) of a line offset from the centre. */
function sharpest(offset: (i: number) => number, w: number): number {
  const { count, xz, heading } = TRACK;
  const at = (i: number) => {
    const k = (i + count) % count;
    const o = offset(k);
    return [xz[k * 2]! - Math.cos(heading[k]!) * o, xz[k * 2 + 1]! + Math.sin(heading[k]!) * o];
  };
  let most = 0;
  for (let i = 0; i < count; i++) {
    const [ax, az] = at(i - w) as [number, number];
    const [bx, bz] = at(i) as [number, number];
    const [cx, cz] = at(i + w) as [number, number];
    const turn = Math.atan2(cx - bx, cz - bz) - Math.atan2(bx - ax, bz - az);
    const angle = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    most = Math.max(most, angle / (Math.hypot(cx - ax, cz - az) / 2));
  }
  return most;
}

describe('the fast line', () => {
  it('stays on the tarmac and uses both sides of it', () => {
    expect(Math.max(...fastLine().map(Math.abs))).toBeLessThanOrEqual(FAST_LINE_REACH + 1e-4);
    expect(Math.min(...fastLine())).toBeLessThan(-0.9 * FAST_LINE_REACH);
    expect(Math.max(...fastLine())).toBeGreaterThan(0.9 * FAST_LINE_REACH);
  });

  it('bends less than the centre line at the sharpest corner, and has no kinks', () => {
    // At 24 samples it eases less: the stretches held parallel round the jumps take some room.
    for (const [w, share] of [
      [4, 0.9],
      [24, 0.95],
    ] as const) {
      expect(sharpest((i) => fastLine()[i]!, w)).toBeLessThan(share * sharpest(() => 0, w));
    }
  });

  it('runs parallel to the road from before each ramp to past its flight', () => {
    for (const at of JUMP_ATS) {
      const lip = at * trackLength;
      const level = fastLineAt(lip);
      for (let d = -LINES.jumpBefore; d < 25; d += 1)
        expect(fastLineAt(lip + d)).toBeCloseTo(level, 4);
    }
  });

  it('is continuous round the lap, across the start line too', () => {
    let step = 0;
    for (let d = -2; d < trackLength + 2; d += 0.25) {
      step = Math.max(step, Math.abs(fastLineAt(d + 0.25) - fastLineAt(d)));
    }
    expect(step).toBeLessThan(0.1);
    expect(fastLineAt(trackLength + 3)).toBeCloseTo(fastLineAt(3), 5);
  });
});
