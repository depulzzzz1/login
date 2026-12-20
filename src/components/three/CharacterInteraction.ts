import type { CameraTargetPreset, CharacterMood, CharacterSceneView } from './types';

export interface NormalizedGaze {
  x: number;
  y: number;
}

export function clampGaze(x: number, y: number): NormalizedGaze {
  return {
    x: Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0,
    y: Number.isFinite(y) ? Math.max(-1, Math.min(1, y)) : 0,
  };
}

export function mapPointerToGaze(params: {
  clientX: number;
  clientY: number;
  rectLeft: number;
  rectTop: number;
  rectWidth: number;
  rectHeight: number;
}): NormalizedGaze {
  const cx = params.rectLeft + params.rectWidth / 2;
  const cy = params.rectTop + params.rectHeight / 2;
  const halfW = Math.max(120, params.rectWidth * 1.15);
  const halfH = Math.max(120, params.rectHeight * 1.15);
  return clampGaze((params.clientX - cx) / halfW, (cy - params.clientY) / halfH);
}

export function resolveMoodClipName(mood: CharacterMood): string {
  switch (mood) {
    case 'password':
      return 'CoverEyes';
    case 'peek':
    case 'curious':
    case 'watching':
      return 'Curious';
    case 'loading':
      return 'Thinking';
    case 'error':
      return 'Sad';
    case 'welcome':
      return 'Wave';
    case 'success':
      return 'Happy';
    case 'idle':
    default:
      return 'Idle';
  }
}

export function getCameraPresetForView(
  view: CharacterSceneView,
  mood: CharacterMood,
  isMobile: boolean,
): CameraTargetPreset {
  const baseZ = isMobile ? 4.55 : 4.18;

  if (mood === 'success' || mood === 'welcome') {
    return {
      position: [0.05, 1.3, view === 'dashboard' ? baseZ - 0.12 : baseZ - 0.45],
      lookAt: [0, 1.05, 0],
      fov: 35,
      characterX: 0,
      characterRotY: 0.08,
    };
  }

  switch (view) {
    case 'register':
      return {
        position: [-0.26, 1.34, baseZ + 0.08],
        lookAt: [0.04, 1.05, 0],
        fov: 36,
        characterX: 0.12,
        characterRotY: -0.2,
      };
    case 'forgot-password':
      return {
        position: [0.22, 1.36, baseZ + 0.12],
        lookAt: [0, 1.05, 0],
        fov: 36,
        characterX: -0.04,
        characterRotY: 0.14,
      };
    case 'dashboard':
      return {
        position: [0, 1.28, baseZ - 0.12],
        lookAt: [0, 1.04, 0],
        fov: 35,
        characterX: 0,
        characterRotY: 0.06,
      };
    case 'login':
    default:
      return {
        position: [0.16, 1.28, baseZ],
        lookAt: [0, 1.05, 0],
        fov: 36,
        characterX: -0.04,
        characterRotY: 0.1,
      };
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}
