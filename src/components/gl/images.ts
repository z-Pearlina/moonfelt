import { AlphaType, ColorType, loadData, type SkImage, Skia } from '@shopify/react-native-skia';
import { useEffect, useReducer } from 'react';

const ready = new Map<number, SkImage>();
const pending = new Map<number, Promise<void>>();
let white: SkImage | null = null;

function whitePixel() {
  white ??= Skia.Image.MakeImage(
    { width: 1, height: 1, alphaType: AlphaType.Opaque, colorType: ColorType.RGBA_8888 },
    Skia.Data.fromBytes(new Uint8Array([255, 255, 255, 255])),
    4,
  );
  return white;
}

function load(mod: number) {
  if (ready.has(mod)) return Promise.resolve();
  let p = pending.get(mod);
  if (!p) {
    p = loadData(mod, (d) => Skia.Image.MakeImageFromEncoded(d))
      .then((img) => {
        if (img) ready.set(mod, img);
      })
      .catch(() => {})
      .finally(() => pending.delete(mod));
    pending.set(mod, p);
  }
  return p;
}

/** Decode textures while the splash screen is still up, so the kitten never pops in. */
export function preloadTextures(mods: readonly number[]) {
  return Promise.all(mods.map(load)).then(() => undefined);
}

/** Textures are decoded once and shared by every canvas in the app. */
export function useTextures(mods: readonly (number | null)[]): SkImage[] | null {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const key = mods.join();
  useEffect(() => {
    let alive = true;
    const missing = mods.filter((m): m is number => m !== null && !ready.has(m));
    if (missing.length) void preloadTextures(missing).then(() => alive && bump());
    return () => {
      alive = false;
    };
    // `key` stands for the contents of `mods`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const out = mods.map((m) => (m === null ? whitePixel() : (ready.get(m) ?? null)));
  return out.every(Boolean) ? (out as SkImage[]) : null;
}
