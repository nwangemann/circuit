import { describe, expect, it } from 'vitest';
import { stripGlsl } from './glsl-strip.ts';

describe('stripGlsl', () => {
  it('drops comments, indentation and blank lines from tagged shader text only', () => {
    const source = [
      'const A = /* glsl */ `',
      '  // a note',
      '  float x = 1.0; // trailing',
      '',
      '  /* block',
      '     note */',
      '  #include <colorspace_fragment>',
      '  float y = ${v};',
      '`;',
      'const B = `  // kept',
      '`;',
    ].join('\n');
    expect(stripGlsl(source)).toBe(
      [
        'const A = /* glsl */ `',
        'float x = 1.0;',
        '#include <colorspace_fragment>',
        'float y = ${v};',
        '`;',
        'const B = `  // kept',
        '`;',
      ].join('\n'),
    );
  });
});
