/// <reference types="jest" />
import { type CatInput, type CatMood, CHEW_MS, fadeOf, headPoint, initialCat, JUMP_MS, LAYERS, MOODS, MOVE_MS, poseAt, settleLight, stepCat, uniformsFor } from '@/components/cat/director';
import { CAT_BODY, CAT_UNIFORMS, FRAME } from '@/components/cat/shader';
import { skslFor } from '@/components/gl/sksl';
import { blank, type ShaderDef } from '@/components/gl/types';
import { ROOM } from '@/components/room/shader';

const CAT: ShaderDef = { id: 'cat', space: [FRAME, FRAME], uniforms: CAT_UNIFORMS, body: CAT_BODY };
const input = (mood: CatMood, more: Partial<CatInput> = {}): CatInput => ({ mood, key: 1, down: 0, fx: 552, fy: 480, vx: 0, vy: 0, look: 0, lx: 0, ly: 0, ...more });
const env = { tint: [1, 1, 1, 0], amb: [1, 1, 1], lamp: [0, 0, 0], glow: 0, sick: 0 };

/** Skia refuses to draw, and takes the app down with it, if a uniform is missing or has the wrong size. */
function expectComplete(set: Record<string, number[]>, def: ShaderDef) {
  for (const [name, size] of Object.entries(def.uniforms)) {
    expect([name, set[name]?.length]).toEqual([name, size]);
    expect(set[name].every(Number.isFinite)).toBe(true);
  }
}

test('a layer that has never been drawn still has every uniform', () => {
  expectComplete(blank(CAT), CAT);
  expectComplete(blank(ROOM), ROOM);
});

test.each(MOODS)('%s: twenty seconds of movement stay smooth and finite', (mood) => {
  const s = initialCat('idle');
  let before = s.y;
  for (let ms = 0; ms < 20_000; ms += 16.7) {
    const i = input(mood, { down: mood === 'pet' ? 1 : 0, fx: 552 + 160 * Math.sin(ms / 300), vx: 600 * Math.cos(ms / 300), look: mood === 'watch' ? 1 : 0, lx: 900, ly: 1000, dir: Math.sin(ms / 900), vel: Math.cos(ms / 250) });
    stepCat(s, i, 16.7);
    settleLight(s, env, 16.7);
    const shown = LAYERS.filter((p) => fadeOf(p, s) > 0.004);
    expect(shown.length).toBeGreaterThan(0);
    for (const p of shown) expectComplete(uniformsFor(p, s, i, env, fadeOf(p, s)), CAT);
    expect(Object.values(headPoint(1, s, 636, 446)).every(Number.isFinite)).toBe(true);
    expect(Math.abs(s.y - before)).toBeLessThan(60); // no teleporting
    before = s.y;
    // turned, mirrored or upside down, but never stretched out of shape
    expect(Math.abs(s.flip)).toBeLessThanOrEqual(1.001);
    expect(Math.abs(s.rot)).toBeLessThanOrEqual(400);
  }
  expect([mood, s.pose]).toEqual([mood, poseAt(mood, s.mt, Math.cos((20_000 - 16.7) / 250))]);
});

test('every move ends with her back on her paws', () => {
  for (const [mood, ms] of Object.entries(MOVE_MS) as [CatMood, number][]) {
    const s = initialCat('idle');
    for (let t = 0; t < ms; t += 16.7) stepCat(s, input(mood), 16.7);
    for (let t = 0; t < 900; t += 16.7) stepCat(s, input('idle', { key: 2 }), 16.7);
    expect([mood, Math.round(s.y), Math.abs(Math.round(s.rot)) % 360, Math.round(s.flip * 10) / 10]).toEqual([mood, 0, 0, 1]);
  }
});

test('hopping to the right she looks to the right', () => {
  const s = initialCat('idle');
  for (let t = 0; t < 500; t += 16.7) stepCat(s, input('hop', { dir: 1 }), 16.7);
  expect(s.flip).toBeLessThan(-0.95);
  for (let t = 0; t < 500; t += 16.7) stepCat(s, input('hop', { dir: -1 }), 16.7);
  expect(s.flip).toBeGreaterThan(0.95);
});

test('under falling snacks she opens her mouth just in time', () => {
  const s = initialCat('catch');
  for (let t = 0; t < 400; t += 16.7) stepCat(s, input('catch', { vel: 0 }), 16.7);
  expect(s.pose).toBe(1);
  stepCat(s, input('catch', { vel: 1 }), 16.7);
  expect(s.pose).toBe(8);
});

test('a slow phone (5 fps) or a long pause never breaks her', () => {
  const s = initialCat('idle');
  for (const [mood, dt] of [['idle', 200], ['jump', 200], ['eat', 4000], ['no', 200], ['sleep', 60_000], ['wake', 200], ['idle', 1]] as [CatMood, number][]) {
    for (let n = 0; n < 40; n++) {
      stepCat(s, input(mood), dt);
      settleLight(s, env, dt);
      expect(s.x.every((v) => Math.abs(v) < 60)).toBe(true);
    }
    expectComplete(uniformsFor(s.pose, s, input(mood), env, 1), CAT);
  }
});

test('she blinks, she jumps and lands, and the fish gets eaten', () => {
  const s = initialCat('idle');
  let shut = 0;
  for (let ms = 0; ms < 15_000; ms += 16.7) {
    stepCat(s, input('idle'), 16.7);
    if (uniformsFor(1, s, input('idle'), env, 1).uEye[0] > 0.8) shut += 1;
  }
  expect(shut).toBeGreaterThan(15); // eyes really close
  let top = 0;
  for (let ms = 0; ms < JUMP_MS + 100; ms += 16.7) {
    stepCat(s, input('jump', { key: 2 }), 16.7);
    top = Math.min(top, s.y);
  }
  expect(top).toBeLessThan(-150);
  expect(s.y).toBeCloseTo(0);
  for (let ms = 0; ms < CHEW_MS; ms += 16.7) stepCat(s, input('eat', { key: 3 }), 16.7);
  expect(uniformsFor(3, s, input('eat', { key: 3 }), env, 1).uMoon2[2]).toBeGreaterThan(0.95);
});

test('the shaders compile in Skia, the engine that draws on phones', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const init = require('canvaskit-wasm') as (o: object) => Promise<{ RuntimeEffect: { Make: (s: string, cb: (e: string) => void) => { getUniformCount: () => number; getUniformName: (i: number) => string } | null } }>;
  const { resolve } = require as unknown as { resolve: (id: string) => string };
  const kit = await init({ locateFile: (f: string) => resolve(`canvaskit-wasm/bin/${f}`) });
  for (const def of [CAT, ROOM]) {
    let problem = '';
    const effect = kit.RuntimeEffect.Make(skslFor(def), (e) => (problem = e));
    expect(problem).toBe('');
    const names = Array.from({ length: effect!.getUniformCount() }, (_, i) => effect!.getUniformName(i));
    expect(names.sort()).toEqual(['uRes', ...Object.keys(def.uniforms)].sort());
  }
}, 30_000);
