import test from 'node:test';
import assert from 'node:assert/strict';
import { HAIR_SPRING_DEFAULT, stepSpring } from './springPhysics';

test('stepSpring converges smoothly toward target and damps velocity', () => {
  let state = { value: 0, velocity: 0 };
  for (let i = 0; i < 120; i++) {
    state = stepSpring(state, 0.2, 1 / 60, HAIR_SPRING_DEFAULT);
  }
  assert.ok(Math.abs(state.value - 0.2) < 0.005, `Expected convergence near 0.2, got ${state.value}`);
  assert.ok(Math.abs(state.velocity) < 0.02, `Expected damped velocity, got ${state.velocity}`);
});

test('stepSpring clamps excessive displacement and sanitizes non-finite inputs', () => {
  const clamped = stepSpring({ value: 0, velocity: 100 }, 0, 0.05, {
    stiffness: 80,
    damping: 8,
    maxDisplacement: 0.25,
  });
  assert.ok(Math.abs(clamped.value) <= 0.250001);

  const sanitized = stepSpring({ value: Number.NaN, velocity: Number.POSITIVE_INFINITY }, Number.NaN, 0.016);
  assert.equal(Number.isFinite(sanitized.value), true);
  assert.equal(Number.isFinite(sanitized.velocity), true);
});
