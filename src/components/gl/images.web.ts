import { Asset } from 'expo-asset';

const ready = new Map<number, Promise<HTMLImageElement>>();

export function loadTexture(mod: number): Promise<HTMLImageElement> {
  let p = ready.get(mod);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('texture'));
      img.src = Asset.fromModule(mod).uri;
    });
    ready.set(mod, p);
  }
  return p;
}

export function preloadTextures(mods: readonly number[]) {
  return Promise.all(mods.map((m) => loadTexture(m).catch(() => null))).then(() => undefined);
}
