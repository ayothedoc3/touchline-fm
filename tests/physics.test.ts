import { describe, expect, it } from 'vitest';
import { ROLL_DECEL } from '../src/sim/constants';
import { groundPassVelocity, loftedPassVelocity, predictBall, stepBall } from '../src/sim/physics';
import type { BallState } from '../src/sim/types';

const H = 1 / 80;

function body(vx: number, vy: number, vz: number, z = 0) {
  return { pos: { x: 0, y: 0, z }, vel: { x: vx, y: vy, z: vz } };
}

describe('ball physics', () => {
  it('a rolling ball slows to a stop at about v^2 / 2a', () => {
    const b = body(10, 0, 0);
    for (let i = 0; i < 80 * 20; i++) stepBall(b, H);
    expect(b.vel.x).toBe(0);
    expect(b.pos.x).toBeCloseTo((10 * 10) / (2 * ROLL_DECEL), 0);
  });

  it('a ground pass arrives at the target at roughly the requested speed', () => {
    const v = groundPassVelocity(20, 0, 5);
    const b = body(v.x, v.y, v.z);
    while (b.pos.x < 20) stepBall(b, H);
    expect(b.vel.x).toBeGreaterThan(4.5);
    expect(b.vel.x).toBeLessThan(5.5);
  });

  it('a lofted pass first lands near its target', () => {
    for (const d of [20, 35, 50]) {
      const v = loftedPassVelocity(0, d);
      const b = body(v.x, v.y, v.z);
      stepBall(b, H);
      while (b.pos.z > 0) stepBall(b, H);
      expect(Math.abs(b.pos.y - d)).toBeLessThan(d * 0.15);
      expect(Math.abs(b.pos.x)).toBeLessThan(1e-9);
    }
  });

  it('bounces lose height', () => {
    const b = body(0, 0, 0, 5);
    while (b.pos.z > 0 || b.vel.z < 0) stepBall(b, H); // fall and first bounce
    let peak = 0;
    for (let i = 0; i < 200; i++) {
      stepBall(b, H);
      peak = Math.max(peak, b.pos.z);
    }
    expect(peak).toBeGreaterThan(0.5);
    expect(peak).toBeLessThan(5 * 0.55 * 0.55 + 0.2);
  });

  it('predictBall matches stepping the ball and does not move it', () => {
    const ball: BallState = {
      ...body(12, 3, 4),
      owner: null,
      held: false,
      lastTouch: null,
      lastTeam: null,
      passBy: null,
      shotBy: null,
      intendedReceiver: null,
    };
    const p = predictBall(ball, 1);
    const copy = body(12, 3, 4);
    for (let t = 0; t < 1; t += 0.05) stepBall(copy, 0.05);
    expect(p.x).toBeCloseTo(copy.pos.x, 9);
    expect(p.y).toBeCloseTo(copy.pos.y, 9);
    expect(ball.pos.x).toBe(0);
  });
});
