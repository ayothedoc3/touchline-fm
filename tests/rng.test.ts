import { describe, expect, it } from 'vitest';
import { createRng, nextFloat, nextInt, nextNoise } from '../src/sim/rng';

describe('rng', () => {
  it('gives the same sequence for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 1000; i++) expect(nextFloat(a)).toBe(nextFloat(b));
  });

  it('gives different sequences for different seeds', () => {
    const a = createRng(1);
    const b = createRng(2);
    const same = Array.from({ length: 20 }, () => nextFloat(a) === nextFloat(b)).filter(Boolean).length;
    expect(same).toBeLessThan(2);
  });

  it('stays in range', () => {
    const r = createRng(7);
    for (let i = 0; i < 5000; i++) {
      const f = nextFloat(r);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = nextInt(r, 6);
      expect(Number.isInteger(n) && n >= 0 && n < 6).toBe(true);
    }
  });

  it('noise is centred, unit spread and bounded', () => {
    const r = createRng(9);
    let sum = 0;
    let sq = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const v = nextNoise(r);
      expect(Math.abs(v)).toBeLessThanOrEqual(3);
      sum += v;
      sq += v * v;
    }
    expect(Math.abs(sum / n)).toBeLessThan(0.03);
    expect(Math.sqrt(sq / n)).toBeGreaterThan(0.95);
    expect(Math.sqrt(sq / n)).toBeLessThan(1.05);
  });
});
