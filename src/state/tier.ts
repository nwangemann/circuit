import { pickTier, TIERS, type DeviceInfo } from '../core/quality.ts';

/** The unmasked renderer string, read once from a throwaway canvas; empty when unavailable. */
function readRenderer(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return '';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

const nav = navigator as Navigator & { deviceMemory?: number };

/** The name the script in `index.html` already read, so a second context is not made for it. */
const known = (window as { circuitGpu?: unknown }).circuitGpu;

const device: DeviceInfo = {
  renderer: typeof known === 'string' ? known : readRenderer(),
  cores: nav.hardwareConcurrency || undefined,
  memory: nav.deviceMemory,
  coarse: window.matchMedia('(pointer: coarse)').matches,
};

/** The tier for this page load; `?tier=high|medium|low` chooses by hand. */
export const TIER = pickTier(device, new URLSearchParams(window.location.search).get('tier'));

/** What the tier draws. Import from scene files only, never from the shell. */
export const QUALITY_OF = TIERS[TIER];
