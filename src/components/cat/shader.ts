/**
 * The kitten is one photo-like wool texture per pose. This shader bends it like a real felt toy:
 * the head turns and tilts, ears fold, the tail curls, the chest breathes and the wool follows your finger.
 *
 * The body below is plain GLSL-style code shared by both renderers:
 *  - phones: Skia runtime effect (ShaderView.tsx)
 *  - web:    WebGL (ShaderView.web.tsx)
 * T0 = pose, T1 = motion map (r head, g tail, b ears above / arms below uArm.w), T2 = wool hidden under the eyes / treat.
 */
export const FRAME = 1280;

export const CAT_UNIFORMS = {
  uBox: 4, // texture rectangle inside the 1280 frame
  uPBox: 4, // patch rectangle
  uSq: 4, // squash x, squash y, breath, lean
  uNeck: 4, // neck x, y, head angle, head squash
  uHead: 4, // head dx, dy, turn x, turn y
  uFace: 4, // face centre and radii
  uTail: 4, // base x, y, sway, curl
  uTailC: 4, // spiral centre x, y, scarf tint on/off, purr
  uEarP: 4, // ear pivots L xy, R xy
  uEar: 4, // ear angles L, R, split x, eye radius
  uArmP: 4, // shoulders L xy, R xy
  uArm: 4, // arm angles L, R, split x, first row that belongs to the arms
  uArmT: 4, // paws dragged L xy, R xy
  uPress: 4, // finger x, y, drag x, drag y
  uEyes: 4, // eye centres L xy, R xy
  uEye: 4, // lid 0..1, curve -1 relaxed .. 1 happy, tilt, highlight shift x
  uCheek: 4, // cheek centres
  uMoon: 4, // crescent x, y, radius, glow
  uMoon2: 4, // crescent angle, blush, bite, highlight shift y
  uScarf: 4, // scarf rectangle x0, y0, x1, y1
  uTint: 4, // scarf colour, fade
  uAmb: 4, // room light colour, wool boil seed
  uLamp: 4, // lamp light colour, sick
} as const;

export const CAT_BODY = /* glsl */ `
vec2 rot(vec2 v, float a) { float c = cos(a); float s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec4 pose(vec2 s) {
  vec2 uv = (s - uBox.xy) / uBox.zw;
  if (uv.x < 0.001 || uv.y < 0.001 || uv.x > 0.999 || uv.y > 0.999) { return vec4(0.0); }
  return T0(uv);
}
vec3 patchAt(vec2 s) { return T2(clamp((s - uPBox.xy) / uPBox.zw, vec2(0.01), vec2(0.99))).rgb; }

// where a bit of wool at s moves to
vec2 forward(vec2 s, vec3 w) {
  vec2 v = s;
  float low = step(uArm.w, s.y);
  float left = step(s.x, mix(uEar.z, uArm.z, low));
  vec2 ep = mix(mix(uEarP.zw, uEarP.xy, left), mix(uArmP.zw, uArmP.xy, left), low);
  v = ep + rot(v - ep, mix(mix(uEar.y, uEar.x, left), mix(uArm.y, uArm.x, left), low) * w.b);
  v += mix(uArmT.zw, uArmT.xy, left) * w.b * low;
  vec2 fr = (s - uFace.xy) / uFace.zw;
  float dome = sqrt(max(0.0, 1.0 - dot(fr, fr)));
  v += uHead.zw * (dome - 0.22 * w.b * (1.0 - low)) * w.r;
  v.y += (v.y - uNeck.y) * uNeck.w * w.r;
  v = uNeck.xy + rot(v - uNeck.xy, uNeck.z * w.r) + uHead.xy * w.r;
  float t = w.g * (1.0 - w.r);
  v = uTailC.xy + rot(v - uTailC.xy, uTail.w * t * t);
  v = uTail.xy + rot(v - uTail.xy, uTail.z * smoothstep(0.0, 0.45, t));
  float up = clamp((1190.0 - s.y) / 900.0, 0.0, 1.0);
  v.y -= uSq.z * up * 15.0;
  v.x += (s.x - 560.0) * uSq.z * 0.02 * up * (1.0 - up) * 3.0;
  v.x += uSq.w * up * up;
  return v;
}

vec4 shade(vec2 p) {
  vec2 g = vec2(560.0 + (p.x - 560.0) / uSq.x, 1190.0 + (p.y - 1190.0) / uSq.y);
  // stroking drags the wool along with the finger
  vec2 pd = (g - uPress.xy) / 165.0;
  g -= uPress.zw * exp(-dot(pd, pd) * 1.6);
  vec2 s = g;
  for (int i = 0; i < 4; i++) {
    vec3 w = T1(clamp(s / 1280.0, vec2(0.002), vec2(0.998))).rgb;
    s = g - (forward(s, w) - s);
  }
  // where two parts would overlap, drop the strands that belong to neither
  float slip = length(forward(s, T1(clamp(s / 1280.0, vec2(0.002), vec2(0.998))).rgb) - g);
  // stop-motion "boil": the fibres resettle a few times a second
  vec2 bq = s / 26.0 + uAmb.w * 7.31;
  s += (vec2(vnoise(bq), vnoise(bq + 31.7)) - 0.5) * 2.2;

  vec4 c = pose(s) * (1.0 - smoothstep(5.0, 14.0, slip));
  float a = c.a;

  // --- glass bead eyes: moving highlight, eyelids of wool, stitched lashes
  float R = uEar.w;
  if (R > 1.0) {
    for (int k = 0; k < 2; k++) {
      vec2 ec = k == 0 ? uEyes.xy : uEyes.zw;
      vec2 e = rot(s - ec, -uEye.z);
      float r = length(e) / R;
      if (r < 1.9) {
        if (r < 1.0) { c = pose(s - vec2(uEye.w, uMoon2.w) * (1.0 - r * r)); }
        float lid = uEye.x;
        float x = e.x / R; float y = e.y / R;
        // the lid's edge is a soft arch; outer corners sit a little lower, so half-closed always looks gentle
        float mid = 4.0 * lid * (1.0 - lid); float outer = k == 0 ? -x : x;
        float bend = mix(uEye.y * mix(0.25, 0.42, lid), 0.62 + 0.16 * uEye.y, mid * 0.9);
        float line = mix(-1.5, 0.18, lid) + bend * (x * x - 0.45) + outer * mid * 0.17;
        float inside = 1.0 - smoothstep(1.22, 1.42, r);
        float cover = smoothstep(0.05, -0.05, y - line) * inside * step(0.02, lid);
        cover = max(cover, smoothstep(0.86, 0.98, lid) * inside);
        vec3 wool = patchAt(s) * a;
        // the lid is thick: it throws a little shade on the glass
        c.rgb *= 1.0 - 0.45 * smoothstep(0.34, 0.0, y - line) * smoothstep(0.1, 0.4, lid) * (1.0 - step(1.0, r)) * (1.0 - cover);
        c.rgb = mix(c.rgb, wool * mix(1.0, 0.93, mid * smoothstep(-0.5, 0.0, y - line)), cover);
        float shut = smoothstep(0.62, 1.0, lid); float reach = mix(0.94, 1.62, shut);
        float th = mix(0.055, 0.17, shut) * smoothstep(reach, reach * 0.55, abs(x));
        float lash = smoothstep(th + 0.05, th - 0.05, abs(y - line)) * step(abs(x), reach) * smoothstep(0.34, 0.8, lid);
        float twist = 0.72 + 0.28 * sin((x * 1.3 + (y - line) * 2.4) * 9.0);
        c.rgb = mix(c.rgb, vec3(0.23, 0.15, 0.11) * twist * a, lash);
      }
    }
  }
  // --- the treat gets nibbled away
  if (uMoon2.z > 0.001) {
    float b = uMoon2.z; float eat = 0.0;
    vec2 q = s - vec2(546.0, 716.0);
    q += (vec2(vnoise(s / 9.0), vnoise(s / 9.0 + 9.0)) - 0.5) * 9.0;
    eat = max(eat, smoothstep(-4.0, 4.0, 62.0 * smoothstep(0.02, 0.22, b) - length(q - vec2(-34.0, -52.0))));
    eat = max(eat, smoothstep(-4.0, 4.0, 64.0 * smoothstep(0.24, 0.44, b) - length(q - vec2(44.0, -44.0))));
    eat = max(eat, smoothstep(-4.0, 4.0, 86.0 * smoothstep(0.46, 0.68, b) - length(q - vec2(2.0, -16.0))));
    eat = max(eat, smoothstep(-4.0, 4.0, 230.0 * smoothstep(0.70, 0.98, b) - length(q)));
    vec2 pu = (s - uPBox.xy) / uPBox.zw;
    if (pu.x > 0.02 && pu.y > 0.02 && pu.x < 0.98 && pu.y < 0.98) { c.rgb = mix(c.rgb, patchAt(s) * a, eat); }
  }
  // --- knitted scarf takes any colour (it is the only green thing on the cat)
  vec3 u = c.rgb / max(a, 0.004);
  if (uTailC.z > 0.5 && s.x > uScarf.x && s.x < uScarf.z && s.y > uScarf.y && s.y < uScarf.w) {
    float m = smoothstep(-0.052, -0.024, u.g - u.r) * smoothstep(0.02, 0.10, u.g);
    float l = dot(u, vec3(0.30, 0.59, 0.11)) / 0.62;
    u = mix(u, clamp(uTint.rgb * mix(0.42, 1.0, clamp(l, 0.0, 1.0)) * (l > 1.0 ? 1.0 + (l - 1.0) * 0.55 : 1.0) * mix(0.72, 1.04, clamp(l, 0.0, 1.0)), 0.0, 1.0), m);
  }
  // --- blush
  vec2 c1 = (s - uCheek.xy) / 62.0; vec2 c2 = (s - uCheek.zw) / 58.0;
  float bl = (exp(-dot(c1, c1)) + exp(-dot(c2, c2))) * uMoon2.y;
  u = mix(u, u * vec3(1.02, 0.78, 0.76), clamp(bl, 0.0, 1.0));
  // --- a poorly kitten looks a little pale
  float lum = dot(u, vec3(0.30, 0.59, 0.11));
  u = mix(u, mix(vec3(lum), u, 0.74) * vec3(0.98, 1.0, 0.985), uLamp.w);
  // --- light of the room: soft ambient + lamp from the right + bulbs from above
  float side = smoothstep(250.0, 1150.0, s.x); float top = 1.0 - smoothstep(180.0, 900.0, s.y);
  u *= uAmb.rgb + uLamp.rgb * (0.18 + 0.82 * side * side + 0.30 * top);
  // --- the crescent glows at night
  if (uMoon.w > 0.001) {
    vec2 m = s - uMoon.xy; float ph = -0.5934 + uMoon2.x;
    float cr = uMoon.z * 0.86;
    float d1 = length(m) - uMoon.z; float d2 = length(m - vec2(cos(ph), sin(ph)) * uMoon.z * 0.535) - uMoon.z * 0.705;
    float sd = max(d1, -d2);
    float core = smoothstep(2.0, -3.0, sd); float halo = exp(-max(sd, 0.0) / (cr * 0.42)) * (1.0 - core);
    u += vec3(1.0, 0.80, 0.42) * core * uMoon.w * (0.55 + 0.45 * lum) + vec3(1.0, 0.72, 0.36) * halo * uMoon.w * 0.34;
  }
  u = min(u, vec3(1.0));
  // --- poses melt into each other strand by strand
  float f = uTint.w;
  if (f < 0.999) {
    float n = vnoise(p / 15.0) * 0.6 + vnoise(p / 5.0) * 0.4;
    a *= smoothstep(n - 0.12, n + 0.12, f * 1.24 - 0.12);
  }
  return vec4(u * a, a);
}
`;
