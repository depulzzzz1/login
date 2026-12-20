import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExportFilename,
  buildSkinStorageKey,
  clampSurfaceEdit,
  normalizeHexColor,
  parseSavedSkinEdits,
  resolveFriendlyMaterialLabel,
  resolvePresetForMaterial,
  type MaterialSurfaceEdit,
} from './skinEditor';

const DEFAULT_MAT: MaterialSurfaceEdit = {
  color: '#FFFFFF',
  roughness: 0.7,
  metalness: 0,
  emissive: '#000000',
  emissiveIntensity: 0,
  opacity: 1,
  wireframe: false,
};

test('normalizeHexColor handles full, shorthand, and invalid hex strings safely', () => {
  assert.equal(normalizeHexColor('#a1b2c3', '#000000'), '#A1B2C3');
  assert.equal(normalizeHexColor('#f8a', '#000000'), '#FF88AA');
  assert.equal(normalizeHexColor('invalid', '#FFFFFF'), '#FFFFFF');
  assert.equal(normalizeHexColor(null, '#123456'), '#123456');
});

test('clampSurfaceEdit keeps PBR sliders within safe rendering bounds', () => {
  const clamped = clampSurfaceEdit(
    {
      color: 'bad',
      roughness: 1.9,
      metalness: -0.4,
      emissive: '#0ff',
      emissiveIntensity: 9,
      opacity: 0.02,
      wireframe: true,
    },
    DEFAULT_MAT,
  );
  assert.deepEqual(clamped, {
    color: '#FFFFFF',
    roughness: 1,
    metalness: 0,
    emissive: '#00FFFF',
    emissiveIntensity: 2,
    opacity: 0.2,
    wireframe: true,
  });
});

test('resolveFriendlyMaterialLabel cleans GLB and Meshy material names', () => {
  assert.equal(resolveFriendlyMaterialLabel('Material_hair_mat.001', 0), 'Hair');
  assert.equal(resolveFriendlyMaterialLabel('default_pbr_0', 2), '0');
  assert.equal(resolveFriendlyMaterialLabel('', 1), 'Surface 2');
  assert.equal(resolveFriendlyMaterialLabel('Sweater Trim', 0), 'Sweater Trim');
});

test('resolvePresetForMaterial restores original and differentiates hair/skin/sculpts', () => {
  assert.deepEqual(
    resolvePresetForMaterial('original', { name: 'Hair', defaultState: DEFAULT_MAT }),
    DEFAULT_MAT,
  );
  const obsidianHair = resolvePresetForMaterial('obsidian', { name: 'Hair', defaultState: DEFAULT_MAT });
  assert.notEqual(obsidianHair.color, DEFAULT_MAT.color);
  assert.ok(obsidianHair.emissiveIntensity > 0);

  const outline = resolvePresetForMaterial('clay', { name: 'Outline', defaultState: DEFAULT_MAT });
  assert.deepEqual(outline, DEFAULT_MAT);

  const claySculpt = resolvePresetForMaterial('clay', { name: 'Surface 1', defaultState: DEFAULT_MAT });
  assert.equal(claySculpt.color, '#DFC194');
});

test('parseSavedSkinEdits and storage/export helpers guard against malformed input', () => {
  assert.deepEqual(parseSavedSkinEdits('not-json'), {});
  assert.deepEqual(parseSavedSkinEdits('[]'), {});
  assert.deepEqual(parseSavedSkinEdits('{"Hair":{"color":"#abcdef","roughness":0.4,"extra":123}}'), {
    Hair: { color: '#ABCDEF'.toLowerCase(), roughness: 0.4 },
  });
  assert.equal(buildSkinStorageKey('Meshy_AI_Frosty Gaze.glb'), 'kiriya:skin:meshy_ai_frosty_gaze_glb');
  assert.equal(
    buildExportFilename('Meshy_AI_Frosty_Gaze_20261220_generate.glb'),
    'Meshy_AI_Frosty_Gaze_20261220_generate-skin-edited.glb',
  );
});
