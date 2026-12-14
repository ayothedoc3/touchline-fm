import { AIR_DRAG, BOUNCE_FRICTION, BOUNCE_RESTITUTION, GRAVITY, MAX_KICK_SPEED, ROLL_DECEL } from './constants';
import { clamp, len } from './math';
import type { BallState, Vec2, Vec3 } from './types';

interface Body {
  pos: Vec3;
  vel: Vec3;
}

/**
 * Advance a free ball by dt. In the air: gravity plus quadratic drag. On the ground: constant
 * rolling deceleration. Bounces lose height and some horizontal speed.
 * Not modelled yet: spin/curve, posts and crossbar, the net, wind.
 */
export function stepBall(b: Body, dt: number): void {
  const { pos, vel } = b;
  if (pos.z > 0 || vel.z > 0) {
    const sp = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z);
    const k = AIR_DRAG * sp * dt;
    vel.x -= vel.x * k;
    vel.y -= vel.y * k;
    vel.z -= vel.z * k + GRAVITY * dt;
    pos.x += vel.x * dt;
    pos.y += vel.y * dt;
    pos.z += vel.z * dt;
    if (pos.z <= 0) {
      pos.z = 0;
      if (-vel.z > 1) {
        vel.z = -vel.z * BOUNCE_RESTITUTION;
        vel.x *= BOUNCE_FRICTION;
        vel.y *= BOUNCE_FRICTION;
      } else {
        vel.z = 0;
      }
    }
    return;
  }
  const sp = len(vel.x, vel.y);
  if (sp > 0) {
    const ns = Math.max(0, sp - ROLL_DECEL * dt);
    const f = ns / sp;
    vel.x *= f;
    vel.y *= f;
  }
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
}

/** Ground pass that arrives at (dx, dy) still rolling at roughly arriveSpeed. */
export function groundPassVelocity(dx: number, dy: number, arriveSpeed: number): Vec3 {
  const d = len(dx, dy);
  if (d < 1e-6) return { x: 0, y: 0, z: 0 };
  const v0 = Math.min(MAX_KICK_SPEED, Math.sqrt(arriveSpeed * arriveSpeed + 2 * ROLL_DECEL * d));
  return { x: (dx / d) * v0, y: (dy / d) * v0, z: 0 };
}

/** Lofted ball whose first bounce lands near (dx, dy). Drag is compensated only roughly. */
export function loftedPassVelocity(dx: number, dy: number): Vec3 {
  const d = len(dx, dy);
  if (d < 1e-6) return { x: 0, y: 0, z: 0 };
  const flight = clamp(0.8 + d / 30, 0.9, 2.4);
  const vh = Math.min(MAX_KICK_SPEED, (d / flight) * (1 + AIR_DRAG * d * 0.45));
  return { x: (dx / d) * vh, y: (dy / d) * vh, z: 0.5 * GRAVITY * flight };
}

/** Where a free ball will be after t seconds, by stepping a copy of it. */
export function predictBall(b: BallState, t: number, step = 0.05): Vec2 {
  const copy: Body = { pos: { ...b.pos }, vel: { ...b.vel } };
  for (let elapsed = 0; elapsed < t; elapsed += step) stepBall(copy, step);
  return { x: copy.pos.x, y: copy.pos.y };
}
