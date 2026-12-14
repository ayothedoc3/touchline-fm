import type { Vec2 } from './types';

// Only +, -, *, / and sqrt in the sim core. Those are exactly rounded in IEEE 754, so results
// match across browsers. Trig and Math.hypot are not guaranteed to, so they're avoided here.

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function len(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

export function dist(a: Vec2, b: Vec2): number {
  return len(a.x - b.x, a.y - b.y);
}

export function dist2(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/** Distance from point p to segment a-b, and where along the segment (0..1) the closest point is. */
export function segmentDistance(p: Vec2, a: Vec2, b: Vec2): { d: number; t: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const l2 = abx * abx + aby * aby;
  if (l2 < 1e-9) return { d: dist(p, a), t: 0 };
  const t = clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / l2, 0, 1);
  return { d: len(a.x + abx * t - p.x, a.y + aby * t - p.y), t };
}
