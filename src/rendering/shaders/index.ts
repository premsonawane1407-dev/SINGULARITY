import { ShaderChunk } from 'three';
import blackholeVert from './blackhole.vert.glsl?raw';
import blackholeFrag from './blackhole.frag.glsl?raw';
import noiseChunk from './chunks/noise.glsl?raw';
import starfieldChunk from './chunks/starfield.glsl?raw';

/**
 * GLSL lives in real .glsl files (syntax-highlightable, diff-able). Shared snippets are registered
 * as three.js shader chunks so shaders can `#include <sg_noise>` them.
 */
let registered = false;
export function registerShaderChunks(): void {
  if (registered) return;
  // ShaderChunk is typed as a fixed object of three's built-in chunks; custom names need a widened view.
  const chunks = ShaderChunk as Record<string, string>;
  chunks['sg_noise'] = noiseChunk;
  chunks['sg_starfield'] = starfieldChunk;
  registered = true;
}

export const shaders = {
  blackholeVert,
  blackholeFrag,
} as const;
