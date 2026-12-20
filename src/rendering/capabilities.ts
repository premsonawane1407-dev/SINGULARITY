/** Thrown when the browser/GPU cannot run the observatory. */
export class UnsupportedGpuError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedGpuError';
  }
}

export interface WebGLProbe {
  ok: boolean;
  reason?: string;
}

/**
 * Probe WebGL2 on a throw-away canvas so the real canvas is never bound to a failed context.
 * (WebGL2 is mandatory; there is deliberately no WebGL1 or WebGPU path — decision D-03.)
 */
export function probeWebGL2(): WebGLProbe {
  if (typeof document === 'undefined') return { ok: false, reason: 'No DOM available.' };
  const canvas = document.createElement('canvas');
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl2');
  } catch {
    gl = null;
  }
  if (!gl) {
    return {
      ok: false,
      reason:
        'This browser or GPU did not provide a WebGL 2 context. Enable hardware acceleration, update your graphics drivers, or try a current version of Chrome, Edge, Firefox or Safari.',
    };
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { ok: true };
}

/** True for renderer strings that indicate CPU rendering (very slow for ray tracing). */
export function isSoftwareRenderer(rendererString: string): boolean {
  return /swiftshader|llvmpipe|software|softpipe|microsoft basic render/i.test(rendererString);
}
