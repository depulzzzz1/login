import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampGaze,
  getCameraPresetForView,
  mapPointerToGaze,
  resolveMoodClipName,
} from './CharacterInteraction';

test('clampGaze constrains out-of-range and non-finite inputs cleanly', () => {
  assert.deepEqual(clampGaze(3.5, -2.1), { x: 1, y: -1 });
  assert.deepEqual(clampGaze(Number.NaN, Number.POSITIVE_INFINITY), { x: 0, y: 0 });
  assert.deepEqual(clampGaze(0.25, -0.4), { x: 0.25, y: -0.4 });
});

test('mapPointerToGaze returns centered zero gaze and directional offsets', () => {
  const center = mapPointerToGaze({
    clientX: 250,
    clientY: 250,
    rectLeft: 100,
    rectTop: 100,
    rectWidth: 300,
    rectHeight: 300,
  });
  assert.equal(center.x, 0);
  assert.equal(center.y, 0);

  const rightUp = mapPointerToGaze({
    clientX: 500,
    clientY: 50,
    rectLeft: 100,
    rectTop: 100,
    rectWidth: 300,
    rectHeight: 300,
  });
  assert.ok(rightUp.x > 0);
  assert.ok(rightUp.y > 0);
});

test('resolveMoodClipName maps all character moods to AnimationClip names', () => {
  assert.equal(resolveMoodClipName('idle'), 'Idle');
  assert.equal(resolveMoodClipName('password'), 'CoverEyes');
  assert.equal(resolveMoodClipName('peek'), 'Curious');
  assert.equal(resolveMoodClipName('watching'), 'Curious');
  assert.equal(resolveMoodClipName('error'), 'Sad');
  assert.equal(resolveMoodClipName('loading'), 'Thinking');
  assert.equal(resolveMoodClipName('success'), 'Happy');
  assert.equal(resolveMoodClipName('welcome'), 'Wave');
});

test('getCameraPresetForView shifts position for register, zooms on success, and widens on mobile', () => {
  const login = getCameraPresetForView('login', 'idle', false);
  const register = getCameraPresetForView('register', 'curious', false);
  const success = getCameraPresetForView('login', 'success', false);
  const mobile = getCameraPresetForView('login', 'idle', true);

  assert.notEqual(login.characterX, register.characterX);
  assert.ok(success.position[2] < login.position[2], 'Camera should zoom closer on success');
  assert.ok(mobile.position[2] > login.position[2], 'Mobile camera should pull back for framing');
});
