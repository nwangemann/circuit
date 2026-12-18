import { Color, MeshLambertMaterial, Vector4 } from 'three';
import { GRASS_LOOK } from '../core/look.ts';
import { PALETTE } from '../core/palette.ts';

const PARS_VERTEX = /* glsl */ `
varying vec3 vGrassWorld;
`;

const WORLD_VERTEX = /* glsl */ `
vGrassWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const PARS_FRAGMENT = /* glsl */ `
varying vec3 vGrassWorld;
uniform vec3 uGrassLit;
uniform vec3 uGrassDark;
uniform vec3 uMow;
uniform vec4 uMottle;
uniform float uFineReach;
uniform vec4 uSheen;
uniform vec2 uSheenFall;
uniform vec4 uGlint;
uniform vec4 uDrops;
float grassHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float grassNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(grassHash(i), grassHash(i + vec2(1, 0)), f.x),
             mix(grassHash(i + vec2(0, 1)), grassHash(i + vec2(1, 1)), f.x), f.y);
}
`;

// The colour: the palette's grass moved toward its lighter or darker green by broad patches,
// fine patches near the eye, and the mown stripes. Each pattern fades out where one pixel
// covers too much of it to draw, so the far grass does not shimmer.
const COLOUR_FRAGMENT = /* glsl */ `
vec3 grassTo = cameraPosition - vGrassWorld;
float grassFar = length(grassTo);
vec2 grassAt = vGrassWorld.xz;
float grassBroad = grassNoise(grassAt * uMottle.x);
float grassTone = (grassBroad - 0.5) * uMottle.y;
grassTone += (grassNoise(grassAt * uMottle.z) - 0.5) * uMottle.w
  * (1.0 - smoothstep(0.3 * uFineReach, uFineReach, grassFar));
float grassAcross = dot(grassAt, uMow.xy);
float grassPixel = fwidth(grassAcross);
float grassEdge = max(grassPixel, 0.02);
float grassStripe = smoothstep(0.5 - grassEdge, 0.5 + grassEdge,
  abs(fract(grassAcross * 0.5) * 2.0 - 1.0)) * 2.0 - 1.0;
grassStripe *= 1.0 - smoothstep(0.15, 0.45, grassPixel);
grassTone += grassStripe * uMow.z;
diffuseColor.rgb = mix(diffuseColor.rgb, grassTone > 0.0 ? uGrassLit : uGrassDark, abs(grassTone));
`;

// The dew, added to the lit colour: a sheen of the sky's colour at a low angle, stronger on the
// stripes mown away from the eye and on damp patches, and a drop here and there that catches
// the floodlight. Both follow how much light is on the ground, so they come up with the masts.
const DEW_FRAGMENT = /* glsl */ `
float grassLight = dot(outgoingLight, vec3(1.0)) / max(dot(diffuseColor.rgb, vec3(1.0)), 1e-4);
float grassCos = clamp(grassTo.y / grassFar, 0.0, 1.0);
float grassDamp = mix(uSheenFall.y, 1.0, smoothstep(0.25, 0.75, grassBroad))
  * (1.0 + 0.35 * grassStripe);
outgoingLight += uSheen.rgb * (uSheen.w * pow(1.0 - grassCos, uSheenFall.x) * grassDamp * grassLight);
if (grassFar < uDrops.w) {
  vec2 grassIn = grassAt * uDrops.x;
  vec2 grassCell = floor(grassIn);
  float grassPick = grassHash(grassCell + 17.0);
  vec2 grassSpot = vec2(grassHash(grassCell + 3.0), grassHash(grassCell + 31.0)) * 0.6 + 0.2;
  float grassSize = max(uDrops.z, 0.7 * max(fwidth(grassIn.x), fwidth(grassIn.y)));
  float grassDrop = 1.0 - smoothstep(0.5 * grassSize, grassSize, length(fract(grassIn) - grassSpot));
  grassDrop *= step(1.0 - uDrops.y, grassPick) * (uDrops.z * uDrops.z) / (grassSize * grassSize);
  float grassTurn = fract(grassPick * 91.0 + dot(grassTo.xz / grassFar, vec2(2.3, 1.7)));
  grassDrop *= smoothstep(0.35, 0.65, abs(grassTurn * 2.0 - 1.0));
  grassDrop *= 1.0 - smoothstep(0.5 * uDrops.w, uDrops.w, grassFar);
  outgoingLight += uGlint.rgb * (uGlint.w * grassDrop * grassLight);
}
`;

/** A palette colour with a fourth number beside it, as one uniform. */
function colour(key: keyof typeof PALETTE, w: number): Vector4 {
  const c = new Color(PALETTE[key]);
  return new Vector4(c.r, c.g, c.b, w);
}

/**
 * The grass of the lit look (`GRASS_LOOK`): three's Lambert material, so the scene's lights and
 * fog act on it as on everything else, with the pattern and the dew worked into its shader.
 */
export function grassMaterial(dew = true): MeshLambertMaterial {
  const { mow, mottle, sheen, glint } = GRASS_LOOK;
  // Each uniform packs a few numbers: `uMow` the stripes' direction over their width and their
  // depth; `uMottle` 1 / span, depth, 1 / fine span, fine depth; `uSheen` and `uGlint` a colour
  // and its share; `uSheenFall` power and dry share; `uDrops` 1 / cell, share, radius, reach.
  const uniforms = {
    uGrassLit: { value: new Color(PALETTE.grassLit) },
    uGrassDark: { value: new Color(PALETTE.grassDark) },
    uMow: {
      value: [Math.cos(mow.bearing) / mow.width, Math.sin(mow.bearing) / mow.width, mow.depth],
    },
    uMottle: {
      value: new Vector4(1 / mottle.span, mottle.depth, 1 / mottle.fineSpan, mottle.fineDepth),
    },
    uFineReach: { value: mottle.fineReach },
    uSheen: { value: colour(sheen.colour, sheen.grazing) },
    uSheenFall: { value: [sheen.power, sheen.dry] },
    uGlint: { value: colour(glint.colour, glint.strength) },
    uDrops: {
      value: new Vector4(1 / glint.cell, glint.share, glint.radius, dew ? glint.reach : 0),
    },
  };
  const material = new MeshLambertMaterial({ color: PALETTE.grass });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${PARS_VERTEX}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${WORLD_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${PARS_FRAGMENT}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${COLOUR_FRAGMENT}`)
      .replace('#include <opaque_fragment>', `${DEW_FRAGMENT}#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'grass';
  return material;
}
