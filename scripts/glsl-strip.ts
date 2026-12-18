import type { Plugin } from 'vite';

/** A template literal tagged `/* glsl *\/`: shader source, which ships as written. */
const GLSL = /\/\* glsl \*\/ `([^`]*)`/g;

/**
 * Removes comments, indentation and blank lines from shader source, which the minifier leaves
 * alone because it is only a string to it. Build only, so the dev server keeps the source as
 * written. Only templates tagged `/* glsl *\/` are touched. The shaders hold no `//` inside a
 * string or `${}` and no line continuations, so a line-based pass is enough.
 */
export function stripGlsl(source: string): string {
  return source.replace(GLSL, (_, body: string) => {
    const lines = body
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((line) => line.replace(/\/\/.*$/, '').trim())
      .filter((line) => line !== '');
    return `/* glsl */ \`\n${lines.join('\n')}\n\``;
  });
}

export function glslStrip(): Plugin {
  return {
    name: 'circuit:glsl-strip',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!/[\\/]src[\\/].*\.tsx?$/.test(id) || !code.includes('/* glsl */')) return null;
      return { code: stripGlsl(code), map: null };
    },
  };
}
