import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMorphTarget,
  classifyRigBone,
  computeModelFitTransform,
  sanitizeDracoDecoderPath,
  sanitizeModelUrl,
} from './glbRigAdapter';

test('classifyMorphTarget maps standard Blender, ARKit, and VRM facial shape keys', () => {
  assert.equal(classifyMorphTarget('eyeBlinkLeft'), 'blinkLeft');
  assert.equal(classifyMorphTarget('Blink_R'), 'blinkRight');
  assert.equal(classifyMorphTarget('Fcl_ALL_Close_Blink'), 'blink');
  assert.equal(classifyMorphTarget('mouthSmile'), 'smile');
  assert.equal(classifyMorphTarget('Happy'), 'smile');
  assert.equal(classifyMorphTarget('Fcl_ALL_Sorrow'), 'sad');
  assert.equal(classifyMorphTarget('Surprised'), 'surprised');
  assert.equal(classifyMorphTarget('curious'), 'curious');
  assert.equal(classifyMorphTarget('Focused_Brows'), 'focused');
  assert.equal(classifyMorphTarget('Sleepy'), 'sleepy');
  assert.equal(classifyMorphTarget('jawOpen'), null);
});

test('classifyRigBone detects head, neck, eye gaze, and secondary hair bones without false positives', () => {
  assert.equal(classifyRigBone('Head'), 'head');
  assert.equal(classifyRigBone('mixamorig:Head'), 'head');
  assert.equal(classifyRigBone('HeadTop_End'), null);
  assert.equal(classifyRigBone('Neck'), 'neck');
  assert.equal(classifyRigBone('LeftEye'), 'leftEye');
  assert.equal(classifyRigBone('Eye.R'), 'rightEye');
  assert.equal(classifyRigBone('Eyelid_L'), null);
  assert.equal(classifyRigBone('Hair_Front_L_01'), 'hair');
  assert.equal(classifyRigBone('Bang_Center_02'), 'hair');
  assert.equal(classifyRigBone('SideLock_R'), 'hair');
  assert.equal(classifyRigBone('BackTuft_03'), 'hair');
  assert.equal(classifyRigBone('LeftArm'), null);
});

test('computeModelFitTransform scales arbitrary GLB exports and grounds feet at y = 0', () => {
  // Centimeter-scale Mixamo/Blender export standing at y = -10..178 (height 188)
  const cmFit = computeModelFitTransform({
    sizeX: 80,
    sizeY: 188,
    sizeZ: 60,
    centerX: 4,
    centerZ: -2,
    minY: -10,
    targetHeight: 1.88,
  });
  assert.ok(Math.abs(cmFit.scale - 0.01) < 1e-6);
  assert.ok(Math.abs(cmFit.positionOffset[0] - -0.04) < 1e-6);
  assert.ok(Math.abs(cmFit.positionOffset[1] - 0.1) < 1e-6);
  assert.ok(Math.abs(cmFit.positionOffset[2] - 0.02) < 1e-6);

  // Degenerate zero-height mesh falls back cleanly without NaN
  const fallback = computeModelFitTransform({
    sizeX: 0,
    sizeY: 0,
    sizeZ: 0,
    centerX: Number.NaN,
    centerZ: Number.POSITIVE_INFINITY,
    minY: Number.NaN,
  });
  assert.equal(Number.isFinite(fallback.scale), true);
  assert.deepEqual(fallback.positionOffset, [0, 0, 0]);

  // Bust-proportioned Meshy AI sculpt (height ~ width)
  const bustFit = computeModelFitTransform({
    sizeX: 1.0,
    sizeY: 1.15,
    sizeZ: 0.9,
    centerX: 0,
    centerZ: 0,
    minY: 0,
  });
  assert.equal(bustFit.isBust, true);
  assert.ok(bustFit.floatBaseY > 0);
  assert.ok(Math.abs(bustFit.scale * 1.15 - 1.48) < 1e-5);
});

test('sanitizeModelUrl and sanitizeDracoDecoderPath ignore placeholder env strings', () => {
  assert.equal(sanitizeModelUrl(''), undefined);
  assert.equal(sanitizeModelUrl('hshbs'), undefined);
  assert.equal(sanitizeModelUrl('https://example.com/page'), undefined);
  assert.equal(
    sanitizeModelUrl('/assets/models/Meshy_AI_Frosty_Gaze_20261220_generate.glb'),
    '/assets/models/Meshy_AI_Frosty_Gaze_20261220_generate.glb',
  );
  assert.equal(
    sanitizeModelUrl('https://cdn.example.com/models/kiriya.glb?v=2'),
    'https://cdn.example.com/models/kiriya.glb?v=2',
  );
  assert.equal(sanitizeModelUrl('blob:http://localhost:3000/1234-5678'), 'blob:http://localhost:3000/1234-5678');

  assert.equal(sanitizeDracoDecoderPath('bdbd'), undefined);
  assert.equal(sanitizeDracoDecoderPath(''), undefined);
  assert.equal(sanitizeDracoDecoderPath('/draco'), '/draco/');
  assert.equal(sanitizeDracoDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/'), 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
});
