import React, { useEffect, useRef } from 'react';
import { useAnimatedReaction } from 'react-native-reanimated';

import { loadTexture } from './images.web';
import type { ShaderDef, ShaderViewProps, UniformSet } from './types';

type Renderer = { draw: (sets: (UniformSet | null)[]) => void; dispose: () => void; ready: Promise<void> };

const VERTEX = 'attribute vec2 a; varying vec2 v; void main() { v = vec2(a.x * 0.5 + 0.5, 0.5 - a.y * 0.5); gl_Position = vec4(a, 0.0, 1.0); }';

function fragmentFor(def: ShaderDef) {
  const uniforms = Object.entries(def.uniforms)
    .map(([name, size]) => `uniform ${size === 1 ? 'float' : `vec${size}`} ${name};`)
    .join('\n');
  return `precision highp float; precision highp int; varying vec2 v; uniform sampler2D t0, t1, t2;
${uniforms}
vec4 T0(vec2 u) { return texture2D(t0, u); } vec4 T1(vec2 u) { return texture2D(t1, u); } vec4 T2(vec2 u) { return texture2D(t2, u); }
${def.body}
void main() { gl_FragColor = shade(v * vec2(${def.space[0]}.0, ${def.space[1]}.0)); }`;
}

function createRenderer(canvas: HTMLCanvasElement, def: ShaderDef, images: readonly (readonly (number | null)[])[]): Renderer | null {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentFor(def)));
  gl.linkProgram(program);
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const at = Object.fromEntries(Object.keys(def.uniforms).map((n) => [n, gl.getUniformLocation(program, n)]));
  [0, 1, 2].forEach((i) => gl.uniform1i(gl.getUniformLocation(program, `t${i}`), i));

  const textures = new Map<number, WebGLTexture>();
  const white = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, white);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  let disposed = false;
  let last: (UniformSet | null)[] = [];

  const upload = async (mod: number) => {
    const img = await loadTexture(mod);
    if (disposed) return;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    textures.set(mod, t);
  };
  const mods = [...new Set(images.flat().filter((m): m is number => m !== null))];

  const draw = (sets: (UniformSet | null)[]) => {
    last = sets;
    if (disposed) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    sets.forEach((set, i) => {
      if (!set || images[i].some((m) => m !== null && !textures.has(m))) return;
      images[i].forEach((m, slot) => {
        gl.activeTexture(gl.TEXTURE0 + slot);
        gl.bindTexture(gl.TEXTURE_2D, m === null ? white : textures.get(m)!);
      });
      for (const [name, size] of Object.entries(def.uniforms)) {
        const v = set[name];
        if (!v) continue;
        if (size === 1) gl.uniform1f(at[name], v[0]);
        else if (size === 2) gl.uniform2f(at[name], v[0], v[1]);
        else if (size === 3) gl.uniform3f(at[name], v[0], v[1], v[2]);
        else gl.uniform4f(at[name], v[0], v[1], v[2], v[3]);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
  };

  return {
    draw,
    ready: Promise.all(mods.map(upload)).then(() => draw(last)),
    dispose() {
      disposed = true;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

/** Web twin of ShaderView.tsx: the same shader body, drawn with WebGL. */
export function ShaderView({ def, layers, width, height, onReady }: ShaderViewProps) {
  const host = useRef<HTMLDivElement | null>(null);
  const renderer = useRef<Renderer | null>(null);
  const frame = useRef(0);
  const latest = useRef<(UniformSet | null)[]>([]);
  const dpr = Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
  const imageKey = layers.map((l) => l.images.join()).join('|');

  useEffect(() => {
    if (!host.current) return;
    // a fresh canvas per renderer: a lost context can never be reused
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.cssText = `width:${width}px;height:${height}px;display:block`;
    host.current.replaceChildren(canvas);
    const r = createRenderer(canvas, def, layers.map((l) => l.images));
    renderer.current = r;
    r?.draw(latest.current);
    void r?.ready.then(() => onReady?.());
    return () => {
      renderer.current = null;
      r?.dispose();
    };
    // `imageKey` stands for the layers' textures
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, imageKey, width, height, dpr]);

  const push = (sets: (UniformSet | null)[]) => {
    latest.current = sets;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      renderer.current?.draw(latest.current);
    });
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useAnimatedReaction(
    () => layers.map((l) => (l.on.value > 0 ? l.uniforms.value : null)),
    (sets) => push(sets),
  );

  // positioned, so it stacks with its neighbours in the same order as on a phone
  return <div ref={host} style={{ position: 'relative', width, height, pointerEvents: 'none' }} />;
}
