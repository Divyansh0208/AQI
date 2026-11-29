/**
 * Shared WebGL2 capability & software-WebGL detection (SwiftShader / llvmpipe / WARP)
 * plus fenceSync-paced afterDraw helper per Three.js performance guidelines.
 */

let cachedSoftwareGl = null;

export function detectSoftwareGl() {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === "undefined") {
    cachedSoftwareGl = false;
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export function hasWebGL2() {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Waits for software-WebGL GPU commands to finish before scheduling the next draw,
 * preventing headless SwiftShader from starving the browser main thread.
 */
export function scheduleAfterDraw(renderer, cb, onTimerId, pauseMs = 80) {
  try {
    const gl = renderer.getContext();
    if (gl && typeof gl.fenceSync === "function") {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          onTimerId(window.setTimeout(poll, 8));
        } else {
          if (sync) gl.deleteSync(sync);
          onTimerId(window.setTimeout(cb, pauseMs));
        }
      };
      onTimerId(window.setTimeout(poll, 8));
      return;
    }
  } catch {
    // Fall through to gentle timer if WebGL1 context lacks fenceSync.
  }
  onTimerId(window.setTimeout(cb, pauseMs));
}
