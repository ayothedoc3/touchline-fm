import { DT, GOAL_HALF_WIDTH, HALF_X, HALF_Y, PITCH_LENGTH, PLAYER_ACCEL, PLAYER_SEPARATION } from './constants';
import { FORMATIONS } from './formations';
import { clamp, dist, dist2, len } from './math';
import { predictBall } from './physics';
import { attackDir, inPenaltyArea, ownGoalSide } from './rules';
import type { MatchState, PlayerState, TeamIndex, Vec2 } from './types';

// Placeholder team behaviour. Deliberately simple: hold a shifting formation shape, the nearest
// defender presses the ball, the next one covers, and the quickest player on each team chases a
// loose ball. Pressing intensity, line height, width, roles and off-ball runs are roadmap items.

export function maxSpeed(p: PlayerState): number {
  return 5.4 + (p.data.ratings.pace / 99) * 3.2;
}

/** Where a player wants to stand right now if nothing else is going on. */
export function anchorFor(s: MatchState, p: PlayerState): Vec2 {
  const dir = attackDir(s, p.team);
  const b = s.ball.pos;
  if (p.slot === 0) {
    const goalX = -dir * HALF_X;
    const dx = b.x - goalX;
    const dy = b.y;
    const d = len(dx, dy) || 1;
    const out = clamp(d * 0.08, 1, 7);
    return { x: goalX + (dx / d) * out, y: (dy / d) * out };
  }
  const slot = FORMATIONS[s.teams[p.team].formation][p.slot];
  const ballF = (b.x * dir + HALF_X) / PITCH_LENGTH;
  const ballY = clamp(b.y / HALF_Y, -1, 1);
  let fx: number;
  let width: number;
  if (s.possessionTeam === p.team) {
    fx = 0.08 + slot.x * 0.95 + (ballF - 0.4) * 0.5;
    width = 1;
  } else {
    fx = slot.x * 0.85 + (ballF - 0.5) * 0.4 + 0.02;
    width = 0.72;
  }
  fx = clamp(fx, slot.role === 'DF' ? 0.07 : 0.12, 0.9);
  const fy = clamp(slot.y * width + ballY * 0.25, -0.94, 0.94);
  return { x: dir * (fx * PITCH_LENGTH - HALF_X), y: fy * HALF_Y };
}

function setTarget(p: PlayerState, t: Vec2, urgency: number): void {
  p.target.x = t.x;
  p.target.y = t.y;
  p.urgency = urgency;
}

/** Pick targets for everyone except the ball carrier (decide.ts steers the carrier). */
export function updateTargets(s: MatchState): void {
  const b = s.ball;
  for (const p of s.players) {
    if (b.owner === p.id) continue;
    setTarget(p, anchorFor(s, p), 0.65);
  }
  if (s.phase !== 'play') return;

  if (b.owner !== null) {
    const carrier = s.players[b.owner];
    if (b.held) return;
    const defenders = s.players
      .filter((p) => p.team !== carrier.team && p.slot !== 0)
      .sort((a, c) => dist2(a.pos, carrier.pos) - dist2(c.pos, carrier.pos) || a.id - c.id);
    const presser = defenders[0];
    setTarget(presser, { x: carrier.pos.x + carrier.vel.x * 0.3, y: carrier.pos.y + carrier.vel.y * 0.3 }, 1);
    // Near goal, a second defender closes the carrier down too.
    const carrierGoalDist = Math.abs(ownGoalSide(s, presser.team) * HALF_X - carrier.pos.x);
    if (carrierGoalDist < 22) {
      const second = defenders[2];
      setTarget(second, { x: carrier.pos.x, y: carrier.pos.y }, 1);
    }
    // Defenders near their own goal pick up the closest attacker and stand goal-side of them.
    const ownX = ownGoalSide(s, presser.team) * HALF_X;
    const taken = new Set<number>([presser.id, defenders[1].id]);
    if (carrierGoalDist < 22) taken.add(defenders[2].id);
    for (const d of defenders) {
      if (taken.has(d.id) || Math.abs(ownX - d.target.x) > 30) continue;
      let mark: PlayerState | null = null;
      let best = 144;
      for (const a of s.players) {
        if (a.team !== carrier.team || a.id === carrier.id || a.slot === 0) continue;
        const dd = dist2(a.pos, d.target);
        if (dd < best) {
          best = dd;
          mark = a;
        }
      }
      if (!mark) continue;
      const gx = ownX - mark.pos.x;
      const gy = -mark.pos.y;
      const gl = len(gx, gy) || 1;
      setTarget(d, { x: mark.pos.x + (gx / gl) * 1.5, y: mark.pos.y + (gy / gl) * 1.5 }, 0.95);
    }
    // Keeper rushes out at a carrier who gets into the box close to goal.
    const keeper = s.players[carrier.team === 0 ? 11 : 0];
    if (inPenaltyArea(carrier.pos, ownGoalSide(s, keeper.team)) && dist(keeper.pos, carrier.pos) < 11) {
      setTarget(keeper, { x: carrier.pos.x, y: carrier.pos.y }, 1);
    }
    const cover = defenders[1];
    const goalX = ownGoalSide(s, cover.team) * HALF_X;
    const gx = goalX - carrier.pos.x;
    const gy = -carrier.pos.y;
    const gl = len(gx, gy) || 1;
    const back = Math.min(5, gl * 0.5);
    setTarget(cover, { x: carrier.pos.x + (gx / gl) * back, y: carrier.pos.y + (gy / gl) * back }, 0.9);
    return;
  }

  // Loose ball: the player on each team who can get there first goes for it.
  for (const team of [0, 1] as TeamIndex[]) {
    let best: PlayerState | null = null;
    let bestT = Infinity;
    const keeperMayChase = inPenaltyArea(b.pos, ownGoalSide(s, team));
    for (const p of s.players) {
      if (p.team !== team) continue;
      if (p.slot === 0 && !keeperMayChase) continue;
      let t = dist(p.pos, b.pos) / maxSpeed(p);
      if (b.intendedReceiver === p.id) t *= 0.5;
      if (t < bestT) {
        bestT = t;
        best = p;
      }
    }
    if (best) setTarget(best, predictBall(b, clamp(bestT, 0.1, 1.5)), 1);
  }

  // Goalkeepers step across to where a shot will cross their line.
  if (b.shotBy !== null) {
    const shooterTeam = s.players[b.shotBy].team;
    const gk = s.players[shooterTeam === 0 ? 11 : 0];
    const side = ownGoalSide(s, gk.team);
    const goalX = side * HALF_X;
    if (b.vel.x * side > 0.5) {
      const t = (goalX - b.pos.x) / b.vel.x;
      const y = b.pos.y + b.vel.y * t;
      setTarget(gk, { x: goalX - side * 0.8, y: clamp(y, -GOAL_HALF_WIDTH, GOAL_HALF_WIDTH) }, 1);
    }
  }
}

/** Steering with an acceleration limit, then a cheap push-apart so players don't overlap. */
export function movePlayers(s: MatchState): void {
  const b = s.ball;
  const maxDv = PLAYER_ACCEL * DT;
  for (const p of s.players) {
    let top = maxSpeed(p) * p.urgency;
    if (b.owner === p.id) top *= 0.82;
    const dx = p.target.x - p.pos.x;
    const dy = p.target.y - p.pos.y;
    const d = len(dx, dy);
    if (d < 2.5) top *= d / 2.5;
    const wx = d > 1e-6 ? (dx / d) * top : 0;
    const wy = d > 1e-6 ? (dy / d) * top : 0;
    let ax = wx - p.vel.x;
    let ay = wy - p.vel.y;
    const al = len(ax, ay);
    if (al > maxDv) {
      ax = (ax / al) * maxDv;
      ay = (ay / al) * maxDv;
    }
    p.vel.x += ax;
    p.vel.y += ay;
    p.pos.x += p.vel.x * DT;
    p.pos.y += p.vel.y * DT;
    const sp = len(p.vel.x, p.vel.y);
    if (sp > 0.3) {
      p.facing.x = p.vel.x / sp;
      p.facing.y = p.vel.y / sp;
    }
  }
  const ps = s.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const c = ps[j];
      const dx = c.pos.x - a.pos.x;
      const dy = c.pos.y - a.pos.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= PLAYER_SEPARATION * PLAYER_SEPARATION || d2 < 1e-12) continue;
      const d = Math.sqrt(d2);
      const push = (PLAYER_SEPARATION - d) * 0.5;
      const nx = dx / d;
      const ny = dy / d;
      a.pos.x -= nx * push;
      a.pos.y -= ny * push;
      c.pos.x += nx * push;
      c.pos.y += ny * push;
    }
  }
  for (const p of ps) {
    p.pos.x = clamp(p.pos.x, -HALF_X - 2, HALF_X + 2);
    p.pos.y = clamp(p.pos.y, -HALF_Y - 2, HALF_Y + 2);
  }
}
