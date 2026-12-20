import { ACESFilmicToneMapping, SRGBColorSpace, Vector2, WebGLRenderer } from 'three';
import type { ShaderConstants } from '../rendering/materials/BlackHoleMaterial';
import { PostPipeline } from '../rendering/postprocessing/PostPipeline';
import { ShipOverlay, type ShipOverlayFrame } from '../rendering/ship/ShipOverlay';
import { UnsupportedGpuError, isSoftwareRenderer, probeWebGL2 } from '../rendering/capabilities';
import { BlackHoleScene, type DebugMode, type FrameInputs } from './BlackHoleScene';

const scratchSize = new Vector2();

export interface RendererInfo {
  /** Unmasked GPU string when the browser exposes it. */
  gpu: string;
  software: boolean;
  drawingBufferWidth: number;
  drawingBufferHeight: number;
  pixelRatio: number;
}

export interface RendererEvents {
  onContextLost?: () => void;
  onContextRestored?: () => void;
  /** Called with the GLSL compiler/linker log when a shader fails to build. */
  onShaderError?: (log: string) => void;
}

/**
 * The WebGL2 renderer. Framework-independent: it takes a canvas and plain data, and knows nothing
 * about React, Zustand or the physics modules (the caller passes in pre-computed values).
 */
export class BlackHoleRenderer {
  private readonly renderer: WebGLRenderer;
  private readonly bhScene: BlackHoleScene;
  private readonly pipeline: PostPipeline;
  /** The ship drawn over the picture in Fly mode (Milestone 08). Created on first use. */
  private overlay: ShipOverlay | null = null;
  private readonly canvas: HTMLCanvasElement;
  private readonly gpu: string;
  private pixelRatio = 1;
  private disposed = false;
  private readonly cleanup: Array<() => void> = [];

  constructor(canvas: HTMLCanvasElement, constants: ShaderConstants, events: RendererEvents = {}) {
    const probe = probeWebGL2();
    if (!probe.ok) throw new UnsupportedGpuError(probe.reason ?? 'WebGL 2 is not available.');

    this.canvas = canvas;
    try {
      this.renderer = new WebGLRenderer({
        canvas,
        antialias: false, // edges are analytically anti-aliased in the shader
        alpha: false,
        depth: true, // only the ship overlay (Fly mode) uses it
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch (error) {
      throw new UnsupportedGpuError(error instanceof Error ? error.message : 'Could not create a WebGL 2 context.');
    }
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.debug.onShaderError = (gl, program, vertexShader, fragmentShader) => {
      const log = [
        gl.getProgramInfoLog(program),
        gl.getShaderInfoLog(vertexShader),
        gl.getShaderInfoLog(fragmentShader),
      ]
        .filter(Boolean)
        .join('\n');
      events.onShaderError?.(log || 'Unknown shader compilation error.');
    };

    this.bhScene = new BlackHoleScene(constants);
    this.pipeline = new PostPipeline(this.renderer, this.bhScene.scene, this.bhScene.camera);

    const gl = this.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'Unknown GPU';

    const lost = (e: Event) => {
      e.preventDefault(); // allows the browser to restore the context
      events.onContextLost?.();
    };
    const restored = () => events.onContextRestored?.();
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    this.cleanup.push(
      () => canvas.removeEventListener('webglcontextlost', lost),
      () => canvas.removeEventListener('webglcontextrestored', restored),
    );
  }

  get info(): RendererInfo {
    const size = this.renderer.getDrawingBufferSize(scratchSize);
    return {
      gpu: this.gpu,
      software: isSoftwareRenderer(this.gpu),
      drawingBufferWidth: size.x,
      drawingBufferHeight: size.y,
      pixelRatio: this.pixelRatio,
    };
  }

  /** Compile the shader off the critical path (uses KHR_parallel_shader_compile where available). */
  async warmUp(): Promise<void> {
    await this.renderer.compileAsync(this.bhScene.scene, this.bhScene.camera);
  }

  /** Resize to a CSS-pixel box at an effective pixel ratio (device ratio × quality scale). */
  resize(cssWidth: number, cssHeight: number, pixelRatio: number): void {
    const w = Math.max(1, Math.floor(cssWidth));
    const h = Math.max(1, Math.floor(cssHeight));
    this.pixelRatio = pixelRatio;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false); // CSS sizes the canvas; we only set the drawing buffer
    this.pipeline.setSize(w, h, pixelRatio);
    const size = this.renderer.getDrawingBufferSize(scratchSize);
    this.bhScene.setResolution(size.x, size.y);
  }

  render(frame: FrameInputs, exposure: number, ship: ShipOverlayFrame | null = null): void {
    if (this.disposed) return;
    this.renderer.toneMappingExposure = exposure;
    this.bhScene.update(frame);
    this.pipeline.setGlow(frame.glow);
    this.pipeline.render();
    if (ship) {
      this.overlay ??= new ShipOverlay();
      const size = this.renderer.getDrawingBufferSize(scratchSize);
      this.overlay.update(ship, size.x / Math.max(1, size.y));
      this.overlay.render(this.renderer);
    } else {
      this.overlay?.hide();
    }
  }

  /**
   * Diagnostics: draw one frame straight to the canvas with the shader in a data-encoding debug mode.
   * No post-processing and no tone mapping, so the 8-bit values read back are exactly what the shader wrote.
   * Call readPixels synchronously afterwards; the next normal render() restores the picture.
   */
  renderDebug(frame: FrameInputs, mode: DebugMode): void {
    if (this.disposed) return;
    this.bhScene.update({ ...frame, debugMode: mode });
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.bhScene.scene, this.bhScene.camera);
  }

  /**
   * Read back RGBA8 pixels from the presented frame. Must be called synchronously after render()
   * (the drawing buffer is not preserved). Coordinates are in drawing-buffer pixels, origin top-left.
   * Used by the browser tests to measure that the shadow is black and the sky is not.
   */
  readPixels(points: ReadonlyArray<{ x: number; y: number }>): number[][] {
    const gl = this.renderer.getContext();
    const height = gl.drawingBufferHeight;
    const out: number[][] = [];
    const buf = new Uint8Array(4);
    for (const p of points) {
      gl.readPixels(Math.round(p.x), height - 1 - Math.round(p.y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      out.push([buf[0] ?? 0, buf[1] ?? 0, buf[2] ?? 0, buf[3] ?? 0]);
    }
    return out;
  }

  /** One read-back of a rectangle (drawing-buffer pixels, origin top-left). Rows are returned top-to-bottom, RGBA. */
  readRegion(x: number, y: number, width: number, height: number): Uint8Array {
    const gl = this.renderer.getContext();
    const bufferHeight = gl.drawingBufferHeight;
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    const bottomUp = new Uint8Array(w * h * 4);
    gl.readPixels(Math.floor(x), bufferHeight - Math.floor(y) - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bottomUp);
    const out = new Uint8Array(bottomUp.length);
    const rowBytes = w * 4;
    for (let row = 0; row < h; row++) {
      out.set(bottomUp.subarray((h - 1 - row) * rowBytes, (h - row) * rowBytes), row * rowBytes);
    }
    return out;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const fn of this.cleanup) fn();
    this.overlay?.dispose();
    this.pipeline.dispose();
    this.bhScene.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  get element(): HTMLCanvasElement {
    return this.canvas;
  }
}
