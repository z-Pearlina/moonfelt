import { Canvas, FilterMode, ImageShader, MipmapMode, Rect, rect, Shader, Skia, type SkRuntimeEffect } from '@shopify/react-native-skia';
import React, { useEffect, useMemo } from 'react';
import { useDerivedValue } from 'react-native-reanimated';

import { useTextures } from './images';
import { skslFor } from './sksl';
import { blank, type ShaderDef, type ShaderLayer, type ShaderViewProps } from './types';

const effects = new Map<string, SkRuntimeEffect | null>();
function effectFor(def: ShaderDef) {
  if (!effects.has(def.id)) effects.set(def.id, Skia.RuntimeEffect.Make(skslFor(def)));
  return effects.get(def.id) ?? null;
}

const UNIT = rect(0, 0, 1024, 1024);
const SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.None };

/** Draws one or more shader layers on the GPU (Skia). The web twin is ShaderView.web.tsx. */
export function ShaderView({ def, layers, width, height, opaque, onReady }: ShaderViewProps) {
  return (
    <Canvas style={{ width, height }} opaque={opaque} pointerEvents="none">
      {layers.map((layer, i) => (
        <Layer key={i} def={def} layer={layer} width={width} height={height} onReady={i === 0 ? onReady : undefined} />
      ))}
    </Canvas>
  );
}

type LayerProps = { def: ShaderDef; layer: ShaderLayer; width: number; height: number; onReady?: () => void };

function Layer({ def, layer, width, height, onReady }: LayerProps) {
  const images = useTextures(layer.images);
  const effect = effectFor(def);
  const { uniforms: source, on } = layer;
  const base = useMemo(() => blank(def), [def]);
  const uniforms = useDerivedValue(() => ({ ...base, ...source.value, uRes: [width, height] }), [width, height, source, base]);
  const w = useDerivedValue(() => (on.value > 0 ? width : 0), [width, on]);
  const ready = !!images && !!effect;
  useEffect(() => {
    if (ready) onReady?.();
  }, [ready, onReady]);
  if (!images || !effect) return null;
  return (
    <Rect x={0} y={0} width={w} height={height}>
      <Shader source={effect} uniforms={uniforms}>
        {images.map((image, i) => (
          <ImageShader key={i} image={image} fit="fill" rect={UNIT} tx="clamp" ty="clamp" sampling={SAMPLING} />
        ))}
      </Shader>
    </Rect>
  );
}
