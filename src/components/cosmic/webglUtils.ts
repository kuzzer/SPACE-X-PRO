import * as THREE from 'three';

export function isSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const testCanvas = document.createElement('canvas');
    const gl =
      testCanvas.getContext('webgl2') ||
      testCanvas.getContext('webgl') ||
      testCanvas.getContext('experimental-webgl');
    if (!gl || !('getParameter' in gl)) return false;
    const ext = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String((gl as WebGLRenderingContext).getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Microsoft Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

export function createSafeWebGLRenderer(
  canvas: HTMLCanvasElement,
  opts?: { alpha?: boolean; shadows?: boolean }
): { renderer: THREE.WebGLRenderer; isSoftware: boolean } | null {
  try {
    const isSoftware = isSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isSoftware,
      alpha: opts?.alpha ?? true,
      precision: 'highp',
      powerPreference: isSoftware ? 'low-power' : 'high-performance',
    });
    const maxDpr = isSoftware ? 1.25 : 3;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    if (opts?.shadows && !isSoftware) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    return { renderer, isSoftware };
  } catch {
    return null;
  }
}

export function disposeSceneResources(scene: THREE.Scene): void {
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).geometry) {
      (obj as THREE.Mesh).geometry.dispose();
    }
    const mat = (obj as THREE.Mesh).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}
