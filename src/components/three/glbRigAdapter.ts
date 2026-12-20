export type GlbMorphKind =
  | 'blink'
  | 'blinkLeft'
  | 'blinkRight'
  | 'smile'
  | 'sad'
  | 'curious'
  | 'surprised'
  | 'focused'
  | 'sleepy';

export type GlbBoneRole = 'head' | 'neck' | 'leftEye' | 'rightEye' | 'hair';

/**
 * Maps common Blender, VRM, ARKit, and Mixamo facial shape key / morph target names
 * to Kiriya Auth's standardized animation expression channels.
 */
export function classifyMorphTarget(name: string): GlbMorphKind | null {
  const lower = name.toLowerCase().replace(/[^a-z0-9]/g, '');

  if (lower.includes('blinkleft') || lower.includes('eyeblinkleft') || lower.includes('blinkl')) {
    return 'blinkLeft';
  }
  if (lower.includes('blinkright') || lower.includes('eyeblinkright') || lower.includes('blinkr')) {
    return 'blinkRight';
  }
  if (lower.includes('blink') || lower.includes('eyesclosed')) {
    return 'blink';
  }
  if (lower.includes('smile') || lower.includes('happy') || lower.includes('joy')) {
    return 'smile';
  }
  if (lower.includes('sad') || lower.includes('frown') || lower.includes('sorrow')) {
    return 'sad';
  }
  if (lower.includes('surpris') || lower.includes('shock')) {
    return 'surprised';
  }
  if (lower.includes('curious') || lower.includes('wonder')) {
    return 'curious';
  }
  if (lower.includes('focus') || lower.includes('determin') || lower.includes('serious')) {
    return 'focused';
  }
  if (lower.includes('sleep') || lower.includes('drowsy') || lower.includes('tired')) {
    return 'sleepy';
  }
  return null;
}

/**
 * Classifies skeletal bone names from Blender/Mixamo/VRM rigs so Kiriya Auth can layer
 * gaze tracking, head look-at, and secondary spring-bone hair motion over AnimationMixer clips.
 */
export function classifyRigBone(name: string): GlbBoneRole | null {
  const lower = name.toLowerCase();
  const compact = lower.replace(/[^a-z0-9]/g, '');

  // Hair / secondary spring bones
  if (
    compact.includes('hair') ||
    compact.includes('bang') ||
    compact.includes('sidelock') ||
    compact.includes('backtuft') ||
    compact.includes('fringe') ||
    compact.includes('ahoge') ||
    compact.includes('strand')
  ) {
    return 'hair';
  }

  // Eye gaze bones
  if (compact.includes('eye') && !compact.includes('eyelid') && !compact.includes('eyebrow')) {
    if (compact.includes('left') || /(^|[_.\-\s])l($|[_.\-\s])/.test(lower) || lower.endsWith('.l') || lower.endsWith('_l')) {
      return 'leftEye';
    }
    if (compact.includes('right') || /(^|[_.\-\s])r($|[_.\-\s])/.test(lower) || lower.endsWith('.r') || lower.endsWith('_r')) {
      return 'rightEye';
    }
  }

  // Head & Neck bones (guard against matching "HeadTop_End" leaf helpers)
  if (compact.includes('head') && !compact.includes('topend') && !compact.includes('end')) {
    return 'head';
  }
  if (compact.includes('neck') && !compact.includes('end')) {
    return 'neck';
  }

  return null;
}

export interface ModelFitTransform {
  scale: number;
  positionOffset: [number, number, number];
  isBust: boolean;
  floatBaseY: number;
}

/**
 * Computes a uniform scale and vertical framing offset so any exported GLB character
 * (full-body or bust sculpt, cm or m scale) sits centered in the Kiriya Auth stage.
 */
export function computeModelFitTransform(params: {
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  centerX: number;
  centerZ: number;
  minY: number;
  targetHeight?: number;
}): ModelFitTransform {
  const safeX = Number.isFinite(params.sizeX) && params.sizeX > 1e-4 ? params.sizeX : 1;
  const safeY = Number.isFinite(params.sizeY) && params.sizeY > 1e-4 ? params.sizeY : 1.88;
  const safeZ = Number.isFinite(params.sizeZ) && params.sizeZ > 1e-4 ? params.sizeZ : 1;
  const safeCenterX = Number.isFinite(params.centerX) ? params.centerX : 0;
  const safeCenterZ = Number.isFinite(params.centerZ) ? params.centerZ : 0;
  const safeMinY = Number.isFinite(params.minY) ? params.minY : 0;

  const horizontalSpan = Math.max(safeX, safeZ);
  const isBust = params.targetHeight === undefined && safeY / horizontalSpan < 1.38;
  const effectiveTargetHeight = params.targetHeight ?? (isBust ? 1.48 : 1.9);
  const floatBaseY = isBust ? 0.34 : 0;

  // Guard against extreme bounding outliers while accommodating cm (180) vs m (1.8) exports
  const rawScale = effectiveTargetHeight / safeY;
  const scale = Math.min(Math.max(rawScale, 0.002), 50);

  const normalizeZero = (n: number) => (n === 0 ? 0 : n);

  return {
    scale,
    isBust,
    floatBaseY,
    positionOffset: [
      normalizeZero(-safeCenterX * scale),
      normalizeZero(-safeMinY * scale),
      normalizeZero(-safeCenterZ * scale),
    ],
  };
}

/**
 * Accepts only valid GLB/GLTF model URLs (blob:, data:, http(s)://, or root/relative .glb/.gltf paths)
 * and rejects empty strings or placeholder env values that would trigger SPA HTML fallbacks.
 */
export function sanitizeModelUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^(blob|data):/i.test(trimmed)) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (/\.(glb|gltf)$/i.test(parsed.pathname)) return trimmed;
    } catch {
      return undefined;
    }
    return undefined;
  }
  const cleanPath = trimmed.split(/[?#]/)[0];
  if (/\.(glb|gltf)$/i.test(cleanPath)) return trimmed;
  return undefined;
}

/**
 * Accepts only absolute http(s) or root-relative directory paths for optional Draco decoder assets.
 */
export function sanitizeDracoDecoderPath(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      new URL(trimmed);
      return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
    } catch {
      return undefined;
    }
  }
  if (trimmed.startsWith('/')) {
    return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
  }
  return undefined;
}
