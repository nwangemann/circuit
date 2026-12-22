import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stripBranches, trimShaderLibrary } from './three-shaders.ts';

const root = join(import.meta.dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.') ? [path] : [];
  });
}

describe('stripBranches', () => {
  it('drops what an undefined name guards and keeps every other block as written', () => {
    const source = [
      'a',
      '#ifdef USE_SHADOWMAP',
      'shadow',
      '#else',
      'plain',
      '#endif',
      '#if defined( USE_ENVMAP ) && defined( STANDARD )',
      'standard',
      '#elif defined( USE_ENVMAP )',
      'envmap',
      '#endif',
      '#if NUM_SPOT_LIGHTS > 0 || defined( USE_FOG )',
      'fog',
      '#endif',
      '#ifndef USE_SKINNING',
      'rigid',
      '#endif',
    ].join('\n');
    const never = new Set(['USE_SHADOWMAP', 'STANDARD', 'NUM_SPOT_LIGHTS', 'USE_SKINNING']);
    expect(stripBranches(source, never).split('\n')).toEqual([
      'a',
      'plain',
      '#if defined( USE_ENVMAP )',
      'envmap',
      '#endif',
      '#if NUM_SPOT_LIGHTS > 0 || defined( USE_FOG )',
      'fog',
      '#endif',
      'rigid',
    ]);
  });
});

describe('trimShaderLibrary', () => {
  const three = readFileSync(join(root, 'node_modules/three/build/three.module.js'), 'utf8');
  const trimmed = trimShaderLibrary(three);

  it('keeps the materials the scene uses and empties the rest of the library', () => {
    // Booleans, so a failure does not print the whole file.
    expect(trimmed.includes('#define LAMBERT')).toBe(true);
    expect(trimmed.includes('gl_PointSize')).toBe(true);
    expect(trimmed.includes('#define STANDARD')).toBe(false);
    expect(trimmed.includes('getShadowMask')).toBe(false);
    expect(trimmed.includes('D_GGX')).toBe(false);
    expect(three.length - trimmed.length).toBeGreaterThan(100_000);
  });

  it('is only asked to drop what the scene does not use', () => {
    // Each of these turns on shader text the build no longer has. Using one means taking its
    // names out of `NEVER`, or its material into `MATERIALS`, in scripts/three-shaders.ts.
    const removed =
      /castShadow|receiveShadow|shadowMap|alphaTest|alphaHash|normalMap|bumpMap|lightMap|aoMap|emissiveMap|specularMap|displacementMap|clippingPlanes|dithering|morphTarget|SkinnedMesh|BatchedMesh|SpotLight|RectAreaLight|logarithmicDepthBuffer|reversedDepthBuffer|Mesh(Standard|Physical|Phong|Toon|Matcap|Normal|Depth|Distance)Material|LineDashedMaterial|ShadowMaterial|toneMapping(?!: NoToneMapping)/;
    const found = sourceFiles(join(root, 'src'))
      .map((file) => [file.slice(root.length + 1), removed.exec(readFileSync(file, 'utf8'))?.[0]])
      .filter(([, hit]) => hit !== undefined);
    expect(found).toEqual([]);
  });
});
