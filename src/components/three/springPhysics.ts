export interface SpringState {
  value: number;
  velocity: number;
}

export interface SpringConfig {
  stiffness: number;
  damping: number;
  maxDisplacement: number;
}

export const HAIR_SPRING_DEFAULT: SpringConfig = {
  stiffness: 92,
  damping: 10.5,
  maxDisplacement: 0.34,
};

/**
 * Advances a critically-damped secondary-motion spring oscillator safely.
 * Clamps dt and guards against non-finite inputs so hair locks never explode or NaN.
 */
export function stepSpring(
  state: SpringState,
  target: number,
  deltaSeconds: number,
  config: SpringConfig = HAIR_SPRING_DEFAULT,
): SpringState {
  const dt = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(0.05, deltaSeconds)) : 0;
  const safeVal = Number.isFinite(state.value) ? state.value : 0;
  const safeVel = Number.isFinite(state.velocity) ? state.velocity : 0;
  const safeTarget = Number.isFinite(target) ? target : 0;

  if (dt === 0) {
    return { value: safeVal, velocity: safeVel };
  }

  const force = (safeTarget - safeVal) * config.stiffness;
  const accel = force - safeVel * config.damping;
  let nextVel = safeVel + accel * dt;
  let nextVal = safeVal + nextVel * dt;

  // Enforce soft max displacement around target to prevent clipping through face/shoulders
  const min = safeTarget - config.maxDisplacement;
  const max = safeTarget + config.maxDisplacement;
  if (nextVal > max) {
    nextVal = max;
    if (nextVel > 0) nextVel *= -0.25;
  } else if (nextVal < min) {
    nextVal = min;
    if (nextVel < 0) nextVel *= -0.25;
  }

  return { value: nextVal, velocity: nextVel };
}
