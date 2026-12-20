export const ALL_PARTS_ID = '__all__';

export interface MaterialSurfaceEdit {
  color: string;
  roughness: number;
  metalness: number;
  emissive: string;
  emissiveIntensity: number;
  opacity: number;
  wireframe: boolean;
}

export interface EditableMaterialEntry {
  id: string;
  name: string;
  defaultState: MaterialSurfaceEdit;
  hasMap: boolean;
  isPbr: boolean;
  hasCustomTexture?: boolean;
}

export interface SkinPresetMeta {
  id: string;
  label: string;
  swatch: string;
}

export const SKIN_PRESETS: SkinPresetMeta[] = [
  { id: 'original', label: 'Original', swatch: '#E9E2FA' },
  { id: 'frosty', label: 'Frosty', swatch: '#DCE8FF' },
  { id: 'lavender', label: 'Lavender', swatch: '#C4B5FD' },
  { id: 'peach', label: 'Peach', swatch: '#FCD6C2' },
  { id: 'clay', label: 'Clay', swatch: '#E2C49A' },
  { id: 'obsidian', label: 'Obsidian', swatch: '#2E2A40' },
];

export const COLOR_SWATCHES = [
  '#FFFFFF',
  '#FDE7DC',
  '#F3C7AF',
  '#C99778',
  '#E4DBFF',
  '#B8A1F5',
  '#93C5FD',
  '#F9A8D4',
  '#FDE68A',
  '#CBD5E1',
  '#475569',
  '#1E1B2E',
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SHORT_HEX_RE = /^#([0-9a-fA-F]{3})$/;

export function normalizeHexColor(raw: string | undefined | null, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (HEX_COLOR_RE.test(trimmed)) return trimmed.toUpperCase();
  const shortMatch = trimmed.match(SHORT_HEX_RE);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function clampSurfaceEdit(
  partial: Partial<MaterialSurfaceEdit>,
  fallback: MaterialSurfaceEdit,
): MaterialSurfaceEdit {
  return {
    color: normalizeHexColor(partial.color, fallback.color),
    roughness: clamp(
      typeof partial.roughness === 'number' ? partial.roughness : fallback.roughness,
      0,
      1,
    ),
    metalness: clamp(
      typeof partial.metalness === 'number' ? partial.metalness : fallback.metalness,
      0,
      1,
    ),
    emissive: normalizeHexColor(partial.emissive, fallback.emissive),
    emissiveIntensity: clamp(
      typeof partial.emissiveIntensity === 'number'
        ? partial.emissiveIntensity
        : fallback.emissiveIntensity,
      0,
      2,
    ),
    opacity: clamp(
      typeof partial.opacity === 'number' ? partial.opacity : fallback.opacity,
      0.2,
      1,
    ),
    wireframe:
      typeof partial.wireframe === 'boolean' ? partial.wireframe : fallback.wireframe,
  };
}

/**
 * Turns arbitrary GLB/Blender/Meshy material names into clean short labels.
 */
export function resolveFriendlyMaterialLabel(rawName: string | undefined | null, index: number): string {
  const cleaned = (rawName ?? '')
    .replace(/\.[0-9]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b(mat|material|pbr|default)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return `Surface ${index + 1}`;
  return cleaned
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 26);
}

/**
 * Maps a named skin preset intelligently onto a single material entry so presets look good
 * on both single-material Meshy AI sculpts and multi-material characters.
 */
export function resolvePresetForMaterial(
  presetId: string,
  entry: Pick<EditableMaterialEntry, 'name' | 'defaultState'>,
): MaterialSurfaceEdit {
  const base = { ...entry.defaultState };
  if (presetId === 'original') return base;

  const lower = entry.name.toLowerCase();
  const isHair = /\b(hair|bangs?|locks?|fringe|ahoge|rambut)\b/.test(lower);
  const isSkin = /\b(skin|face|head|ears?|eyelids?|kulit)\b/.test(lower);
  const isOutfit = /\b(sweater|shirt|cloth(es|ing)?|top|knit|outfit|baju|trim|rib|hoodie)\b/.test(lower);
  const isBottom = /\b(shorts?|pants?|skirt|shoes?|sole|boots?|celana|sepatu)\b/.test(lower);
  const isOutline = /\b(outline|ink|line|eyebrow|brows?|mouth|blush)\b/.test(lower);

  if (isOutline) return base;

  switch (presetId) {
    case 'frosty':
      if (isHair) return clampSurfaceEdit({ color: '#E8F0FF', roughness: 0.34, emissive: '#6D8CFF', emissiveIntensity: 0.14 }, base);
      if (isSkin) return clampSurfaceEdit({ color: '#F7F3F8', roughness: 0.68, emissive: '#93C5FD', emissiveIntensity: 0.04 }, base);
      if (isOutfit) return clampSurfaceEdit({ color: '#EDF2FF', roughness: 0.78 }, base);
      if (isBottom) return clampSurfaceEdit({ color: '#7D92C4', roughness: 0.64 }, base);
      return clampSurfaceEdit({ color: '#D8E6FF', roughness: 0.42, metalness: 0.18, emissive: '#60A5FA', emissiveIntensity: 0.12 }, base);

    case 'lavender':
      if (isHair) return clampSurfaceEdit({ color: '#C9B8FF', roughness: 0.36, emissive: '#7C3AED', emissiveIntensity: 0.12 }, base);
      if (isSkin) return clampSurfaceEdit({ color: '#FFF0EA', roughness: 0.72 }, base);
      if (isOutfit) return clampSurfaceEdit({ color: '#EDE7FF', roughness: 0.86 }, base);
      if (isBottom) return clampSurfaceEdit({ color: '#5B498E', roughness: 0.72 }, base);
      return clampSurfaceEdit({ color: '#C4B5FD', roughness: 0.48, metalness: 0.06, emissive: '#6D28D9', emissiveIntensity: 0.08 }, base);

    case 'peach':
      if (isHair) return clampSurfaceEdit({ color: '#FFE4D6', roughness: 0.44, emissive: '#F59E0B', emissiveIntensity: 0.04 }, base);
      if (isSkin) return clampSurfaceEdit({ color: '#F6CFB9', roughness: 0.72 }, base);
      if (isOutfit) return clampSurfaceEdit({ color: '#FFF5EB', roughness: 0.88 }, base);
      if (isBottom) return clampSurfaceEdit({ color: '#9D6B68', roughness: 0.76 }, base);
      return clampSurfaceEdit({ color: '#F6CBB4', roughness: 0.64, metalness: 0.02 }, base);

    case 'clay':
      if (isHair) return clampSurfaceEdit({ color: '#E8D1AD', roughness: 0.62, metalness: 0.14 }, base);
      if (isSkin) return clampSurfaceEdit({ color: '#E6CFA8', roughness: 0.7, metalness: 0.08 }, base);
      if (isOutfit) return clampSurfaceEdit({ color: '#D4B788', roughness: 0.74, metalness: 0.12 }, base);
      if (isBottom) return clampSurfaceEdit({ color: '#9F8054', roughness: 0.66, metalness: 0.18 }, base);
      return clampSurfaceEdit({ color: '#DFC194', roughness: 0.66, metalness: 0.16, emissive: '#000000', emissiveIntensity: 0 }, base);

    case 'obsidian':
      if (isHair) return clampSurfaceEdit({ color: '#352F52', roughness: 0.28, metalness: 0.32, emissive: '#7C3AED', emissiveIntensity: 0.18 }, base);
      if (isSkin) return clampSurfaceEdit({ color: '#6E6687', roughness: 0.48, metalness: 0.25 }, base);
      if (isOutfit) return clampSurfaceEdit({ color: '#242036', roughness: 0.42, metalness: 0.36 }, base);
      if (isBottom) return clampSurfaceEdit({ color: '#171424', roughness: 0.36, metalness: 0.4 }, base);
      return clampSurfaceEdit({ color: '#2B2540', roughness: 0.32, metalness: 0.48, emissive: '#6D28D9', emissiveIntensity: 0.2 }, base);

    default:
      return base;
  }
}

export function buildSkinStorageKey(modelKey: string): string {
  const safe = modelKey.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_').slice(0, 64);
  return `kiriya:skin:${safe || 'default'}`;
}

export function parseSavedSkinEdits(
  raw: string | null | undefined,
): Record<string, Partial<MaterialSurfaceEdit>> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, Partial<MaterialSurfaceEdit>> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const rec = v as Record<string, unknown>;
      const entry: Partial<MaterialSurfaceEdit> = {};
      if (typeof rec.color === 'string') entry.color = rec.color;
      if (typeof rec.roughness === 'number' && Number.isFinite(rec.roughness)) entry.roughness = rec.roughness;
      if (typeof rec.metalness === 'number' && Number.isFinite(rec.metalness)) entry.metalness = rec.metalness;
      if (typeof rec.emissive === 'string') entry.emissive = rec.emissive;
      if (typeof rec.emissiveIntensity === 'number' && Number.isFinite(rec.emissiveIntensity)) {
        entry.emissiveIntensity = rec.emissiveIntensity;
      }
      if (typeof rec.opacity === 'number' && Number.isFinite(rec.opacity)) entry.opacity = rec.opacity;
      if (typeof rec.wireframe === 'boolean') entry.wireframe = rec.wireframe;
      out[k] = entry;
    }
    return out;
  } catch {
    return {};
  }
}

export function buildExportFilename(sourceName?: string | null): string {
  const base = (sourceName ?? 'kiriya-character')
    .replace(/\.(glb|gltf)$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'kiriya-character'}-skin-edited.glb`;
}
