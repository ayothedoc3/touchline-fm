import type { RngState } from './types';

// mulberry32: tiny, fast, and its whole state is one number, so it lives inside MatchState.
export function createRng(seed: number): RngState {
  return { seed: seed >>> 0 };
}

export function nextFloat(r: RngState): number {
  r.seed = (r.seed + 0x6d2b79f5) >>> 0;
  let t = r.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function nextRange(r: RngState, min: number, max: number): number {
  return min + (max - min) * nextFloat(r);
}

export function nextInt(r: RngState, n: number): number {
  return Math.floor(nextFloat(r) * n);
}

/**
 * Bell-shaped noise with mean 0 and standard deviation 1, bounded to [-3, 3].
 * Sum of three uniforms instead of Box-Muller: no log/cos, so it gives the same bits on every JS engine.
 */
export function nextNoise(r: RngState): number {
  return (nextFloat(r) + nextFloat(r) + nextFloat(r) - 1.5) * 2;
}
