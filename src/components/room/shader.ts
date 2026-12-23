import type { ShaderDef } from '@/components/gl/types';

/**
 * Relights the rendered room. T0 = room in plain daylight (transparent where the window is),
 * T1 = sun through the hoop, evening sun, wall mask · T2 = lamp, bulbs, wainscot mask.
 */
export const ROOM: ShaderDef = {
  id: 'room',
  space: [430, 930],
  uniforms: { uAmb: 3, uSun: 3, uGold: 3, uLamp: 3, uBulb: 3, uWall: 3, uPanel: 3 },
  body: /* glsl */ `
float open3(float v) { return v * v * v * 16.0; }
vec4 shade(vec2 p) {
  vec2 uv = p / vec2(430.0, 930.0);
  vec4 b = T0(uv);
  vec3 a = T1(uv).rgb;
  vec3 l = T2(uv).rgb;
  vec3 c = b.rgb / max(b.a, 0.004);
  c = c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878);
  c *= mix(vec3(1.0), uWall, a.b) * mix(vec3(1.0), uPanel, l.b);
  vec3 light = uAmb + uSun * open3(a.r) + uGold * open3(a.g) + uLamp * open3(l.r) + uBulb * open3(l.g);
  vec3 o = c * light;
  vec3 hi = 0.70 + 0.30 * (1.0 - exp(-(o - 0.70) / 0.30));
  o = mix(o, hi, step(0.70, o));
  o = 1.055 * pow(max(o, vec3(0.0001)), vec3(0.41666)) - 0.055;
  return vec4(clamp(o, 0.0, 1.0) * b.a, b.a);
}
`,
};
