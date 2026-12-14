import {
  BALL_RADIUS,
  CENTER_CIRCLE_RADIUS,
  GOAL_AREA_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  GOAL_PAUSE,
  HALF_X,
  HALF_Y,
  HALFTIME_PAUSE,
  KICKOFF_PAUSE,
  PENALTY_AREA_DEPTH,
  PENALTY_AREA_HALF_WIDTH,
  RESTART_PAUSE,
} from './constants';
import { FORMATIONS } from './formations';
import { clamp, dist2, len } from './math';
import { gainPossession } from './possession';
import type { MatchEvent, MatchEventType, MatchState, PlayerState, TeamIndex, Vec2, Vec3 } from './types';

export type Side = 1 | -1;

/** Which way (+x or -x) a team attacks. Home attacks +x in the first half; ends swap at half time. */
export function attackDir(s: Pick<MatchState, 'half'>, team: TeamIndex): Side {
  const first: Side = team === 0 ? 1 : -1;
  return s.half === 1 ? first : (-first as Side);
}

export function other(team: TeamIndex): TeamIndex {
  return team === 0 ? 1 : 0;
}

/** Match minute as a real number, scaled so a short test half still reads as 0-45 / 45-90. */
export function matchMinute(s: Pick<MatchState, 'half' | 'clock' | 'config'>): number {
  return (s.half - 1) * 45 + (Math.min(s.clock, s.config.halfLength) / s.config.halfLength) * 45;
}

/** Minute as shown in event logs (1st minute is "1'"), capped at the end of the half. */
export function displayMinute(s: Pick<MatchState, 'half' | 'clock' | 'config'>): number {
  return Math.min(Math.floor(matchMinute(s)) + 1, s.half * 45);
}

export function formatClock(s: Pick<MatchState, 'half' | 'clock' | 'config'>): string {
  const total = Math.floor(matchMinute(s) * 60);
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
}

export type BoundaryResult =
  | { kind: 'goal'; side: Side }
  | { kind: 'goalline'; side: Side }
  | { kind: 'touchline'; side: Side }
  | null;

/** Has the whole ball crossed a line, and was it between the posts and under the bar? */
export function checkBoundaries(pos: Vec3): BoundaryResult {
  if (Math.abs(pos.x) > HALF_X + BALL_RADIUS) {
    const side: Side = pos.x > 0 ? 1 : -1;
    if (Math.abs(pos.y) < GOAL_HALF_WIDTH - BALL_RADIUS && pos.z < GOAL_HEIGHT - 2 * BALL_RADIUS) {
      return { kind: 'goal', side };
    }
    return { kind: 'goalline', side };
  }
  if (Math.abs(pos.y) > HALF_Y + BALL_RADIUS) return { kind: 'touchline', side: pos.y > 0 ? 1 : -1 };
  return null;
}

/** The team attacking the goal at this end. */
export function teamAttacking(s: Pick<MatchState, 'half'>, side: Side): TeamIndex {
  return attackDir(s, 0) === side ? 0 : 1;
}

export function inPenaltyArea(pos: Vec2, side: Side): boolean {
  return pos.x * side > HALF_X - PENALTY_AREA_DEPTH && Math.abs(pos.y) < PENALTY_AREA_HALF_WIDTH;
}

export function ownGoalSide(s: Pick<MatchState, 'half'>, team: TeamIndex): Side {
  return -attackDir(s, team) as Side;
}

export function teamPlayers(s: MatchState, team: TeamIndex): PlayerState[] {
  return s.players.filter((p) => p.team === team);
}

export function keeperOf(s: MatchState, team: TeamIndex): PlayerState {
  return s.players[team * 11];
}

export function pushEvent(
  s: MatchState,
  out: MatchEvent[],
  type: MatchEventType,
  text: string,
  team?: TeamIndex,
  player?: number,
): void {
  const e: MatchEvent = { tick: s.tick, minute: displayMinute(s), type, text };
  if (team !== undefined) e.team = team;
  if (player !== undefined) e.player = player;
  s.events.push(e);
  out.push(e);
}

function placeBall(s: MatchState, x: number, y: number, z = 0): void {
  const b = s.ball;
  b.pos = { x, y, z };
  b.vel = { x: 0, y: 0, z: 0 };
  b.owner = null;
  b.held = false;
  b.passBy = null;
  b.shotBy = null;
  b.intendedReceiver = null;
}

function nearestPlayer(s: MatchState, team: TeamIndex, spot: Vec2, allowKeeper: boolean): PlayerState {
  let best: PlayerState | null = null;
  let bestD = Infinity;
  for (const p of s.players) {
    if (p.team !== team || (!allowKeeper && p.slot === 0)) continue;
    const d = dist2(p.pos, spot);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (!best) throw new Error('team has no players');
  return best;
}

function scoreline(s: MatchState): string {
  return s.teams[0].data.short + ' ' + s.teams[0].score + '-' + s.teams[1].score + ' ' + s.teams[1].data.short;
}

/** Teleport both teams to kickoff positions and start the short kickoff pause. */
export function setupKickoff(s: MatchState, team: TeamIndex, out: MatchEvent[]): void {
  for (const p of s.players) {
    const dir = attackDir(s, p.team);
    if (p.slot === 0) {
      p.pos = { x: -dir * (HALF_X - 1), y: 0 };
    } else {
      const slot = FORMATIONS[s.teams[p.team].formation][p.slot];
      const fx = Math.min(slot.x * 0.78, 0.45);
      p.pos = { x: dir * (fx * 2 * HALF_X - HALF_X), y: slot.y * 0.85 * HALF_Y };
      // The defending team has to start outside the centre circle.
      const d = len(p.pos.x, p.pos.y);
      if (p.team !== team && d < CENTER_CIRCLE_RADIUS + 0.5) {
        const k = (CENTER_CIRCLE_RADIUS + 0.5) / Math.max(d, 0.01);
        p.pos = { x: p.pos.x * k, y: p.pos.y * k };
      }
    }
    p.vel = { x: 0, y: 0 };
    p.facing = { x: dir, y: 0 };
    p.target = { ...p.pos };
    p.cooldown = 0;
    p.decisionTimer = 0;
  }
  const kickDir = attackDir(s, team);
  const takers = teamPlayers(s, team).filter((p) => p.slot !== 0);
  const taker = takers[takers.length - 1];
  const partner = takers[takers.length - 2];
  taker.pos = { x: -kickDir * 0.3, y: 0 };
  taker.target = { ...taker.pos };
  partner.pos = { x: -kickDir * 1.5, y: -2.5 };
  partner.target = { ...partner.pos };
  placeBall(s, 0, 0);
  s.possessionTeam = team;
  s.phase = 'kickoff';
  s.phaseTimer = KICKOFF_PAUSE;
  s.restart = { type: 'kickoff', team, spot: { x: 0, y: 0 }, taker: taker.id };
  pushEvent(s, out, 'kickoff', 'Kick-off: ' + s.teams[team].data.name, team, taker.id);
}

export function awardGoal(s: MatchState, side: Side, out: MatchEvent[]): void {
  const scoring = teamAttacking(s, side);
  const t = s.teams[scoring];
  t.score++;
  t.stats.goals++;
  // On target = the shot was saved or went in (counted at the save in sim.ts or here).
  if (s.ball.shotBy !== null && s.players[s.ball.shotBy].team === scoring) t.stats.onTarget++;
  const last = s.ball.lastTouch;
  const scorer = last !== null ? s.players[last] : null;
  const ownGoal = scorer !== null && scorer.team !== scoring;
  const who = scorer ? scorer.data.name + (ownGoal ? ' (own goal)' : '') : 'Unknown';
  pushEvent(s, out, 'goal', 'GOAL! ' + who + ', ' + scoreline(s), scoring, scorer?.id);
  placeBall(s, side * (HALF_X + 1), clamp(s.ball.pos.y, -GOAL_HALF_WIDTH + 0.3, GOAL_HALF_WIDTH - 0.3));
  s.phase = 'dead';
  s.phaseTimer = GOAL_PAUSE;
  s.passOnly = null;
  s.restart = { type: 'kickoff', team: other(scoring), spot: { x: 0, y: 0 }, taker: -1 };
}

/**
 * Ball out of play without a goal. MVP simplification: throw-ins and corners are taken as a
 * short pass by the nearest player, with no set-piece routines. Goal kicks are taken by the keeper.
 */
export function awardOut(s: MatchState, result: { kind: 'goalline' | 'touchline'; side: Side }, out: MatchEvent[]): void {
  const b = s.ball;
  const last: TeamIndex = b.lastTeam ?? 0;
  const ySign: Side = b.pos.y >= 0 ? 1 : -1;
  let team: TeamIndex;
  let spot: Vec2;
  let taker: PlayerState;
  let type: 'throwin' | 'corner' | 'goalkick';
  if (result.kind === 'touchline') {
    type = 'throwin';
    team = other(last);
    spot = { x: clamp(b.pos.x, -HALF_X + 0.5, HALF_X - 0.5), y: result.side * HALF_Y };
    taker = nearestPlayer(s, team, spot, false);
    s.teams[team].stats.throwIns++;
  } else {
    const attacking = teamAttacking(s, result.side);
    const defending = other(attacking);
    if (last === defending) {
      type = 'corner';
      team = attacking;
      spot = { x: result.side * (HALF_X - 0.3), y: ySign * (HALF_Y - 0.3) };
      taker = nearestPlayer(s, team, spot, false);
      s.teams[team].stats.corners++;
    } else {
      type = 'goalkick';
      team = defending;
      spot = { x: result.side * (HALF_X - GOAL_AREA_DEPTH), y: ySign * 4 };
      taker = keeperOf(s, team);
      s.teams[team].stats.goalKicks++;
    }
  }
  placeBall(s, spot.x, spot.y);
  b.lastTeam = last;
  s.phase = 'dead';
  s.phaseTimer = RESTART_PAUSE;
  s.restart = { type, team, spot, taker: taker.id };
  const label = type === 'throwin' ? 'Throw-in' : type === 'corner' ? 'Corner' : 'Goal kick';
  pushEvent(s, out, type, label + ': ' + s.teams[team].data.name, team, taker.id);
}

/** End of a restart pause: the taker is put on the spot with the ball and play resumes. */
export function executeRestart(s: MatchState): void {
  const r = s.restart;
  if (!r || r.taker < 0) throw new Error('no restart to execute');
  const taker = s.players[r.taker];
  taker.pos = { ...r.spot };
  taker.vel = { x: 0, y: 0 };
  // Face into the pitch, toward the centre spot.
  const fl = len(r.spot.x, r.spot.y);
  taker.facing = fl > 1 ? { x: -r.spot.x / fl, y: -r.spot.y / fl } : { x: attackDir(s, taker.team), y: 0 };
  gainPossession(s, taker);
  s.ball.pos = { x: r.spot.x, y: r.spot.y, z: 0 };
  taker.decisionTimer = 0.1;
  s.passOnly = r.type === 'kickoff' ? null : taker.id;
  s.phase = 'play';
  s.restart = null;
}

export function endHalf(s: MatchState, out: MatchEvent[]): void {
  s.clock = s.config.halfLength;
  placeBall(s, s.ball.pos.x, s.ball.pos.y);
  s.passOnly = null;
  s.restart = null;
  if (s.half === 1) {
    s.phase = 'halftime';
    s.phaseTimer = HALFTIME_PAUSE;
    pushEvent(s, out, 'halftime', 'Half time: ' + scoreline(s));
  } else {
    s.phase = 'fulltime';
    s.phaseTimer = 0;
    pushEvent(s, out, 'fulltime', 'Full time: ' + scoreline(s));
  }
}

/** Second half: swap ends (attackDir flips with s.half) and the other team kicks off. */
export function startSecondHalf(s: MatchState, out: MatchEvent[]): void {
  s.half = 2;
  s.clock = 0;
  setupKickoff(s, other(s.firstKickoff), out);
}
