import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import { QUALITY_OF } from '../state/tier.ts';
import { createQuality, QUALITY, stepQuality } from '../core/quality.ts';

/**
 * Adaptive resolution, as in elemental: feeds each frame interval to `core/quality.ts` and
 * applies a new device pixel ratio only when the governor changes it (a handful of times at
 * most). The ratio starts at the display's own, capped at 2. `?quality=off` pins the ratio, for
 * measuring frame work at full resolution where the frame loop is throttled (headless browsers,
 * an embedded browser pane at about 30 Hz), which the governor cannot tell from a slow GPU.
 * Renders nothing.
 */
const pinned = new URLSearchParams(window.location.search).get('quality') === 'off';

export function QualityGovernor() {
  const setDpr = useThree((s) => s.setDpr);
  const quality = useMemo(
    () => createQuality(window.devicePixelRatio || 1, { ...QUALITY, maxDpr: QUALITY_OF.maxDpr }),
    [],
  );
  useFrame((_, delta) => {
    if (pinned) return;
    if (stepQuality(quality, delta * 1000)) setDpr(quality.dpr);
  });
  return null;
}
