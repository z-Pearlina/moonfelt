import type { ShaderDef } from './types';

/** Wrap the shared shader body for Skia. Textures live on a 1024 x 1024 square. */
export function skslFor(def: ShaderDef): string {
  const uniforms = Object.entries(def.uniforms)
    .map(([name, size]) => `uniform ${size === 1 ? 'float' : `float${size}`} ${name};`)
    .join('\n');
  return `uniform shader t0;
uniform shader t1;
uniform shader t2;
uniform float2 uRes;
${uniforms}
vec4 T0(vec2 u) { return vec4(t0.eval(u * 1024.0)); }
vec4 T1(vec2 u) { return vec4(t1.eval(u * 1024.0)); }
vec4 T2(vec2 u) { return vec4(t2.eval(u * 1024.0)); }
${def.body}
half4 main(float2 p) { return half4(shade(p / uRes * float2(${def.space[0]}.0, ${def.space[1]}.0))); }
`;
}
