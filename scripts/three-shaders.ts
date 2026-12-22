import type { Plugin } from 'vite';

/**
 * The built-in three.js materials the scene draws with, by the name of their shader pair in
 * three's `ShaderChunk` (`<name>_vert`, `<name>_frag`). Lines use `meshbasic`. The background and
 * cube pairs are small and stay, so a texture as the scene's background keeps working.
 */
export const MATERIALS = [
  'meshbasic',
  'meshlambert',
  'points',
  'sprite',
  'background',
  'backgroundCube',
  'cube',
  'equirect',
];

/** Chunks the renderer reads by name instead of through an `#include`. */
const ALWAYS = ['colorspace_pars_fragment'];

/**
 * Preprocessor names the renderer never defines for this scene: features nothing here turns on
 * (shadows, morphing, skinning, the texture maps beyond `map`, `alphaMap` and `envMap`, tone
 * mapping, clipping planes, spot and area lights) and the materials left out above. Shader text
 * that is only reached when one of them is defined is removed from the build.
 * `scripts/three-shaders.test.ts` fails when the scene's source starts to use one of them.
 */
export const NEVER = [
  'DITHERING',
  'MATCAP',
  'NUM_CLIPPING_PLANES',
  'NUM_DIR_LIGHT_SHADOWS',
  'NUM_POINT_LIGHT_SHADOWS',
  'NUM_RECT_AREA_LIGHTS',
  'NUM_SPOT_LIGHTS',
  'NUM_SPOT_LIGHT_COORDS',
  'NUM_SPOT_LIGHT_MAPS',
  'NUM_SPOT_LIGHT_SHADOWS',
  'PHONG',
  'PHYSICAL',
  'STANDARD',
  'TONE_MAPPING',
  'TOON',
  'USE_ALPHAHASH',
  'USE_ALPHATEST',
  'USE_ANISOTROPY',
  'USE_ANISOTROPYMAP',
  'USE_AOMAP',
  'USE_BATCHING',
  'USE_BATCHING_COLOR',
  'USE_BUMPMAP',
  'USE_CLEARCOAT',
  'USE_CLEARCOATMAP',
  'USE_CLEARCOAT_NORMALMAP',
  'USE_CLEARCOAT_ROUGHNESSMAP',
  'USE_DISPERSION',
  'USE_DISPLACEMENTMAP',
  'USE_EMISSIVEMAP',
  'USE_GRADIENTMAP',
  'USE_INSTANCING_MORPH',
  'USE_IRIDESCENCE',
  'USE_IRIDESCENCEMAP',
  'USE_IRIDESCENCE_THICKNESSMAP',
  'USE_LIGHTMAP',
  'USE_LIGHT_PROBES_GRID',
  'USE_LOGARITHMIC_DEPTH_BUFFER',
  'USE_MATCAP',
  'USE_METALNESSMAP',
  'USE_MORPHCOLORS',
  'USE_MORPHNORMALS',
  'USE_MORPHTARGETS',
  'USE_NORMALMAP',
  'USE_NORMALMAP_OBJECTSPACE',
  'USE_NORMALMAP_TANGENTSPACE',
  'USE_REVERSED_DEPTH_BUFFER',
  'USE_ROUGHNESSMAP',
  'USE_SHADOWMAP',
  'USE_SHEEN',
  'USE_SHEEN_COLORMAP',
  'USE_SHEEN_ROUGHNESSMAP',
  'USE_SKINNING',
  'USE_SPECULARMAP',
  'USE_SPECULAR_COLORMAP',
  'USE_SPECULAR_INTENSITYMAP',
  'USE_TANGENT',
  'USE_THICKNESSMAP',
  'USE_TRANSMISSION',
  'USE_TRANSMISSIONMAP',
  'USE_UV1',
  'USE_UV2',
  'USE_UV3',
];

/** True, false, or null when the condition depends on a name that may be defined. */
type Truth = boolean | null;

const TOKEN =
  /defined\s*\(\s*\w+\s*\)|defined\s+\w+|\|\||&&|!|\(|\)|[^\s()|&!]+(?:\s*(?:==|!=|>=|<=|>|<)\s*[^\s()|&!]+)?/g;

function both(a: Truth, b: Truth): Truth {
  if (a === false || b === false) return false;
  return a === true && b === true ? true : null;
}

function either(a: Truth, b: Truth): Truth {
  if (a === true || b === true) return true;
  return a === false && b === false ? false : null;
}

/** What an `#if` condition comes to when every name in `never` is undefined (and 0 as a count). */
export function condition(text: string, never: ReadonlySet<string>): Truth {
  const tokens = text.replace(/\/\/.*$/, '').match(TOKEN) ?? [];
  let at = 0;
  const atom = (): Truth => {
    const token = tokens[at++];
    if (token === undefined) return null;
    if (token === '!') {
      const value = atom();
      return value === null ? null : !value;
    }
    if (token === '(') {
      const value = or();
      at++;
      return value;
    }
    const name = /^defined\s*\(?\s*(\w+)/.exec(token)?.[1];
    if (name !== undefined) return never.has(name) ? false : null;
    const count = /^(\w+)\s*>\s*0$/.exec(token)?.[1];
    return count !== undefined && never.has(count) ? false : null;
  };
  const and = (): Truth => {
    let value = atom();
    while (tokens[at] === '&&') {
      at++;
      value = both(value, atom());
    }
    return value;
  };
  const or = (): Truth => {
    let value = and();
    while (tokens[at] === '||') {
      at++;
      value = either(value, and());
    }
    return value;
  };
  const value = or();
  return at < tokens.length ? null : value;
}

interface Block {
  /** Whether the block's condition was settled; an unsettled block keeps its directives. */
  settled: boolean;
  /** Whether lines of the current arm are kept. */
  keep: boolean;
  /** Whether an earlier arm of a settled block was the true one. */
  taken: boolean;
}

/**
 * Removes the arms of `#if`, `#ifdef` and `#ifndef` blocks that cannot be reached while every
 * name in `never` stays undefined, and the directives of the blocks this settles. A block whose
 * condition depends on anything else is left as written.
 */
export function stripBranches(source: string, never: ReadonlySet<string>): string {
  const out: string[] = [];
  const stack: Block[] = [];
  const live = () => stack.every((block) => block.keep);
  for (const line of source.split('\n')) {
    const text = line.trim();
    const open = /^#\s*(ifdef|ifndef|if)\b(.*)$/.exec(text);
    const top = stack.at(-1);
    if (open) {
      const [, kind = '', rest = ''] = open;
      let value: Truth;
      if (kind === 'if') value = condition(rest, never);
      else value = never.has(rest.trim().split(/\s/)[0] ?? '') ? kind === 'ifndef' : null;
      if (value === null && live()) out.push(line);
      stack.push({ settled: value !== null, keep: value !== false, taken: value === true });
    } else if (/^#\s*elif\b/.test(text) && top) {
      if (!top.settled) {
        if (live()) out.push(line);
      } else if (top.taken) {
        top.keep = false;
      } else {
        // Every arm so far was dead, so this one opens the block.
        const value = condition(text.replace(/^#\s*elif/, ''), never);
        top.keep = value !== false;
        top.taken = value === true;
        if (value === null) {
          top.settled = false;
          if (live()) out.push(line.replace(/#(\s*)elif/, '#$1if'));
        }
      }
    } else if (/^#\s*else\b/.test(text) && top) {
      if (top.settled) top.keep = !top.taken;
      else if (live()) out.push(line);
    } else if (/^#\s*endif\b/.test(text) && top) {
      stack.pop();
      if (!top.settled && live()) out.push(line);
    } else if (live()) {
      out.push(line);
    }
  }
  if (stack.length > 0) throw new Error('three-shaders: a conditional block is not closed');
  return out.join('\n');
}

const LIBRARY = /^const ShaderChunk = \{\n([\s\S]*?)\n\};/m;
const ENTRY = /^\t(\w+): ([\w$]+),?$/gm;
const INCLUDE = /#include +<(\w+)>/g;

/**
 * Rewrites three's shader library in the source of `three.module.js`: the shader pairs of
 * materials not in `materials`, and every chunk only they include, become empty strings, and
 * what stays loses the branches `never` rules out. Throws when the file is not laid out as
 * expected, so a three.js upgrade that moves the library fails the build instead of passing
 * through untrimmed.
 */
export function trimShaderLibrary(
  code: string,
  materials: readonly string[] = MATERIALS,
  never: readonly string[] = NEVER,
): string {
  const library = LIBRARY.exec(code)?.[1];
  if (library === undefined) throw new Error('three-shaders: ShaderChunk was not found');
  /** Chunk name to the variable that holds its text. */
  const holders = new Map<string, string>();
  for (const [, name = '', holder = ''] of library.matchAll(ENTRY)) holders.set(name, holder);

  /** Variable to its text, read from the one-line declarations above the library. */
  const texts = new Map<string, string>();
  const wanted = new Set(holders.values());
  const declaration = /^(var|const) ([\w$]+) = (".*");$/gm;
  for (const [, , holder = '', literal = '""'] of code.matchAll(declaration)) {
    if (wanted.has(holder)) texts.set(holder, JSON.parse(literal) as string);
  }

  const off = new Set(never);
  const kept = new Map<string, string>();
  const keep = (name: string): void => {
    if (kept.has(name)) return;
    const text = texts.get(holders.get(name) ?? '');
    if (text === undefined) throw new Error(`three-shaders: no shader chunk named ${name}`);
    const stripped = stripBranches(text, off);
    kept.set(name, stripped);
    for (const [, included = ''] of stripped.matchAll(INCLUDE)) keep(included);
  };
  for (const name of ALWAYS) keep(name);
  for (const material of materials) {
    keep(`${material}_vert`);
    keep(`${material}_frag`);
  }

  const next = new Map<string, string>();
  for (const [name, holder] of holders) next.set(holder, kept.get(name) ?? '');
  return code.replace(declaration, (line, keyword: string, holder: string) => {
    const text = next.get(holder);
    return text === undefined ? line : `${keyword} ${holder} = ${JSON.stringify(text)};`;
  });
}

/** three's WebGL renderer build, the one file that holds the shader library. */
const THREE_MODULE = /[\\/]node_modules[\\/]three[\\/]build[\\/]three\.module\.js$/;

/**
 * Trims three's shader library to what the scene's materials can reach (ADR 3). Build only: the
 * dev server keeps the whole library, so a material or feature outside the lists above works
 * there and draws nothing in the build until the lists name it.
 */
export function threeShaders(): Plugin {
  return {
    name: 'circuit:three-shaders',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!THREE_MODULE.test(id)) return null;
      return { code: trimShaderLibrary(code), map: null };
    },
  };
}
