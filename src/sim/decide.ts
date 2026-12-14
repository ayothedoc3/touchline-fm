import { DT, GOAL_HALF_WIDTH, GRAVITY, HALF_X, HALF_Y } from './constants';
import { clamp, dist, len, segmentDistance } from './math';
import { groundPassVelocity, loftedPassVelocity } from './physics';
import { nextFloat, nextNoise } from './rng';
import { attackDir, keeperOf, other, pushEvent } from './rules';
import type { MatchEvent, MatchState, PlayerState, Vec2, Vec3 } from './types';

// Ball-carrier decisions. A placeholder utility model: score "shoot", the best pass and
// "dribble", add a little noise, take the best. Nothing here knows the score in advance;
// goals only come from where the ball physically goes.

interface PassOption {
  mate: PlayerState;
  score: number;
  lofted: boolean;
}

/** Called every tick for the player with the ball. */
export function carrierAct(s: MatchState, p: PlayerState, out: MatchEvent[]): void {
  if (s.ball.held || s.passOnly === p.id) {
    p.target.x = p.pos.x;
    p.target.y = p.pos.y;
    p.urgency = 0;
  } else {
    keepInPlay(p);
    p.target.x = p.pos.x + p.dribbleDir.x * 4;
    p.target.y = p.pos.y + p.dribbleDir.y * 4;
    p.urgency = 0.9;
  }
  p.decisionTimer -= DT;
  if (p.decisionTimer > 0) return;
  decide(s, p, out);
}

function decide(s: MatchState, p: PlayerState, out: MatchEvent[]): void {
  const dir = attackDir(s, p.team);
  const goal: Vec2 = { x: dir * HALF_X, y: 0 };
  const opps = s.players.filter((o) => o.team !== p.team);
  const mates = s.players.filter((o) => o.team === p.team && o.id !== p.id);
  let nearest = Infinity;
  for (const o of opps) nearest = Math.min(nearest, dist(o.pos, p.pos));
  const pressure = clamp(1 - (nearest - 1) / 5, 0, 1);
  const isKeeper = p.slot === 0;
  const passOnly = isKeeper || s.passOnly === p.id;
  const r = p.data.ratings;

  // Passing options.
  let best: PassOption | null = null;
  for (const m of mates) {
    if (m.slot === 0 && !(pressure > 0.6 && p.pos.x * dir < -25)) continue;
    const d = dist(m.pos, p.pos);
    if (d < 5 || d > (isKeeper ? 60 : 40)) continue;
    const progress = (m.pos.x - p.pos.x) * dir;
    // Interception risk: can an opponent reach the passing lane before the ball gets there?
    const arrive = passArriveSpeed(d);
    const ballSpeed = 0.5 * (Math.sqrt(arrive * arrive + 3.2 * d) + arrive);
    let risk = 0;
    let space = 12;
    for (const o of opps) {
      const sd = segmentDistance(o.pos, p.pos, m.pos);
      const ballTime = (sd.t * d) / ballSpeed;
      const oppTime = Math.max(0, sd.d - 0.8) / 7 + 0.15;
      risk = Math.max(risk, clamp(1 - (oppTime - ballTime) / 0.6, 0, 1));
      space = Math.min(space, dist(o.pos, m.pos));
    }
    const lofted = risk > 0.7 && d > 18;
    if (lofted) risk *= 0.4;
    const mGoal = len(goal.x - m.pos.x, m.pos.y);
    let score = 0.3 + progress / 45 + space / 30 - risk * 1.1 - d / 150;
    if (mGoal < 25) score += (25 - mGoal) / 60;
    if (lofted) score -= 0.08;
    score += nextNoise(s.rng) * 0.06;
    if (!best || score > best.score) best = { mate: m, score, lofted };
  }

  // Shooting.
  let shotScore = -Infinity;
  const gdx = Math.abs(goal.x - p.pos.x);
  const gd = len(goal.x - p.pos.x, p.pos.y);
  if (!passOnly && gd < 30) {
    const angle = (2 * GOAL_HALF_WIDTH * gdx) / (gd * gd);
    let blockers = 0;
    for (const o of opps) {
      if (o.slot === 0) continue;
      const sd = segmentDistance(o.pos, p.pos, goal);
      if (sd.t > 0.02 && sd.t < 0.98 && sd.d < 1) blockers++;
    }
    const q = clamp(angle / 0.75, 0, 1) * (0.55 + 0.45 * (r.shooting / 99)) * (1 - 0.35 * pressure) * Math.pow(0.7, blockers);
    shotScore = q * 1.25 + nextNoise(s.rng) * 0.05;
  }

  // Dribbling.
  let dribbleScore = -Infinity;
  let dribbleDir: Vec2 = p.dribbleDir;
  if (!passOnly) {
    dribbleDir = steerDribble(p, goal, opps);
    let spaceAhead = 15;
    for (const o of opps) {
      const dx = o.pos.x - p.pos.x;
      const dy = o.pos.y - p.pos.y;
      const d = len(dx, dy);
      if (d > 1e-6 && (dx * dribbleDir.x + dy * dribbleDir.y) / d > 0.5) spaceAhead = Math.min(spaceAhead, d);
    }
    dribbleScore = 0.25 + (spaceAhead / 15) * 0.45 - pressure * 0.35 + (r.dribbling / 99) * 0.15 + nextNoise(s.rng) * 0.06;
  }

  const passScore = best ? best.score : -Infinity;
  // Take almost any chance close in; from further out only a good one.
  const shotBar = 0.62 + 0.2 * clamp((gd - 6) / 14, 0, 1);
  if (shotScore > shotBar && shotScore >= passScore && shotScore >= dribbleScore) {
    shoot(s, p, pressure, out);
  } else if (best && passScore >= dribbleScore) {
    passTo(s, p, best.mate, best.lofted, pressure);
  } else if (!passOnly) {
    p.dribbleDir = dribbleDir;
    p.decisionTimer = 0.3 + nextFloat(s.rng) * 0.35;
  } else {
    clear(s, p);
  }
}

function steerDribble(p: PlayerState, goal: Vec2, opps: PlayerState[]): Vec2 {
  let gx = goal.x - p.pos.x;
  let gy = (goal.y - p.pos.y) * 0.6;
  const gl = len(gx, gy) || 1;
  gx /= gl;
  gy /= gl;
  let px = 0;
  let py = 0;
  for (const o of opps) {
    const dx = p.pos.x - o.pos.x;
    const dy = p.pos.y - o.pos.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > 49 || d2 < 1e-6) continue;
    if (-(dx * gx + dy * gy) < 0) continue; // only defenders in front
    px += (dx / d2) * 6;
    py += (dy / d2) * 6;
  }
  let x = gx + px;
  let y = gy + py;
  if (Math.abs(p.pos.y) > HALF_Y - 3) y -= Math.sign(p.pos.y) * 0.8;
  const l = len(x, y) || 1;
  x /= l;
  y /= l;
  return { x, y };
}

function passArriveSpeed(d: number): number {
  return clamp(6 + d * 0.25, 6, 14);
}

/** Don't dribble out of play: turn back in near the touchlines and goal lines. */
function keepInPlay(p: PlayerState): void {
  const dd = p.dribbleDir;
  if (Math.abs(p.pos.y) > HALF_Y - 1.5 && dd.y * p.pos.y > 0) dd.y = -dd.y;
  if (Math.abs(p.pos.x) > HALF_X - 1.5 && dd.x * p.pos.x > 0 && Math.abs(p.pos.y) > GOAL_HALF_WIDTH) dd.x = -dd.x;
}

function kick(s: MatchState, p: PlayerState, v: Vec3, kind: 'pass' | 'shot' | 'clear', receiver: number | null): void {
  const b = s.ball;
  b.owner = null;
  b.held = false;
  b.vel = { x: v.x, y: v.y, z: v.z };
  b.lastTouch = p.id;
  b.lastTeam = p.team;
  b.intendedReceiver = receiver;
  b.passBy = kind === 'pass' ? p.id : null;
  b.shotBy = kind === 'shot' ? p.id : null;
  s.passOnly = null;
  p.cooldown = 0.35;
}

function passTo(s: MatchState, p: PlayerState, m: PlayerState, lofted: boolean, pressure: number): void {
  const lead = lofted ? 1 : 0.6;
  let tx = m.pos.x + m.vel.x * lead;
  let ty = m.pos.y + m.vel.y * lead;
  const d = len(tx - p.pos.x, ty - p.pos.y);
  const err = (0.12 + (1 - p.data.ratings.passing / 99) * 0.55 + pressure * 0.25) * d * 0.05 * (lofted ? 1.6 : 1);
  tx += nextNoise(s.rng) * err;
  ty += nextNoise(s.rng) * err;
  const dx = tx - p.pos.x;
  const dy = ty - p.pos.y;
  const v = lofted ? loftedPassVelocity(dx, dy) : groundPassVelocity(dx, dy, passArriveSpeed(d));
  kick(s, p, v, 'pass', m.id);
  s.teams[p.team].stats.passes++;
}

function shoot(s: MatchState, p: PlayerState, pressure: number, out: MatchEvent[]): void {
  const dir = attackDir(s, p.team);
  const goalX = dir * HALF_X;
  const gk = keeperOf(s, other(p.team));
  const skill = p.data.ratings.shooting / 99;
  // Aim for the side the keeper is leaving open.
  const aimSide = gk.pos.y > 0 ? -1 : 1;
  const aimY = aimSide * (GOAL_HALF_WIDTH - 0.6) * (0.4 + 0.6 * nextFloat(s.rng));
  const d = len(goalX - p.pos.x, p.pos.y);
  const err = (0.9 + (1 - skill) * 1.2 + pressure * 0.8) * d * 0.26;
  const ty = aimY + nextNoise(s.rng) * err;
  const tz = clamp(0.2 + nextFloat(s.rng) * 1.6 + nextNoise(s.rng) * err * 0.5, 0, 6);
  const speed = 18 + skill * 9 + nextFloat(s.rng) * 3;
  const dx = goalX - p.pos.x;
  const dy = ty - p.pos.y;
  const dl = len(dx, dy);
  const flight = dl / speed;
  const vz = (tz + 0.5 * GRAVITY * flight * flight) / flight;
  kick(s, p, { x: (dx / dl) * speed, y: (dy / dl) * speed, z: vz }, 'shot', null);
  const st = s.teams[p.team].stats;
  st.shots++;
  pushEvent(s, out, 'shot', p.data.name + ' shoots from ' + Math.round(d) + ' m', p.team, p.id);
}

/** No safe option: hoof it long and centrally. */
function clear(s: MatchState, p: PlayerState): void {
  const dir = attackDir(s, p.team);
  const tx = clamp(p.pos.x + dir * 40, -HALF_X + 10, HALF_X - 10);
  const ty = p.pos.y * 0.3 + nextNoise(s.rng) * 6;
  kick(s, p, loftedPassVelocity(tx - p.pos.x, ty - p.pos.y), 'clear', null);
}
