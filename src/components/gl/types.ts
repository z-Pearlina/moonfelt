import type { SharedValue } from 'react-native-reanimated';

/** A shader written once for both renderers. `space` is the coordinate system `shade(p)` receives. */
export type ShaderDef = {
  id: string;
  space: readonly [number, number];
  uniforms: Readonly<Record<string, number>>;
  body: string;
};

export type UniformSet = Record<string, number[]>;

/** Every uniform set to zero. Skia refuses to draw (and crashes) if even one is missing, so all layers start from this. */
export function blank(def: ShaderDef): UniformSet {
  return Object.fromEntries(Object.entries(def.uniforms).map(([name, size]) => [name, new Array<number>(size).fill(0)]));
}

export type ShaderLayer = {
  /** up to three textures: T0, T1, T2 (null = plain white) */
  images: readonly (number | null)[];
  uniforms: SharedValue<UniformSet>;
  /** 0 skips the layer completely */
  on: SharedValue<number>;
};

export type ShaderViewProps = {
  def: ShaderDef;
  layers: readonly ShaderLayer[];
  width: number;
  height: number;
  opaque?: boolean;
  onReady?: () => void;
};
