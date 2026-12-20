import { Vector2, type Camera, type Scene, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/** Luminance (linear HDR) above which light spills into the glow. */
const BLOOM_THRESHOLD = 1.0;
const BLOOM_RADIUS = 0.3;

/**
 * HDR post-processing chain.
 *
 *   RenderPass (scene → half-float linear target)
 *   UnrealBloomPass (glow; skipped entirely when the strength is 0)
 *   OutputPass (tone mapping + sRGB encode → canvas)
 *
 * Tone mapping is applied exactly once, here, by the renderer's `toneMapping` setting. Bloom is a
 * photographic effect (lens glare), not a physical simulation, and the UI labels it as such.
 */
export class PostPipeline {
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new Vector2(256, 256), 0.7, BLOOM_RADIUS, BLOOM_THRESHOLD);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  setSize(cssWidth: number, cssHeight: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(cssWidth, cssHeight);
  }

  /** Glow strength; 0 removes the pass from the frame. */
  setGlow(strength: number): void {
    this.bloom.enabled = strength > 0.001;
    this.bloom.strength = strength;
  }

  render(): void {
    this.composer.render();
  }

  dispose(): void {
    this.bloom.dispose();
    this.composer.dispose();
  }
}
