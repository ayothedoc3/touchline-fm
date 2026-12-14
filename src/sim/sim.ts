import {
  BALL_SUBSTEPS,
  CONTROL_HEIGHT,
  CONTROL_RADIUS,
  DEFAULT_HALF_LENGTH,
  BALL_RADIUS,
  DRIBBLE_OFFSET,
  DT,
  GOAL_HALF_WIDTH,
  HALF_X,
  HALF_Y,
  HASH_INTERVAL,
  TACKLE_RANGE,
} from './constants';
import { movePlayers, updateTargets } from './ai';
import { carrierAct } from './decide';
import { HASH_SEED, hashState, mixInt } from './hash';
import { clamp, dist, len } from './math';
import { stepBall } from './physics';
import { gainPossession } from './possession';
import { createRng, nextFloat, nextNoise } from './rng';
import {
  awardGoal,
  awardOut,
  checkBoundaries,
  endHalf,
  executeRestart,
  inPenaltyArea,
  ownGoalSide,
  pushEvent,
  setupKickoff,
  startSecondHalf,
} from './rules';
import type {
  FormationId,
  MatchCommand,
  MatchConfig,
  MatchEvent,
  MatchState,
  PlayerState,
  TeamData,
  TeamIndex,
  TeamStats,
} from './types';

function emptyStats(): TeamStats {
  return {
    goals: 0,
    shots: 0,
    onTarget: 0,
    saves: 0,
    passes: 0,
    passesCompleted: 0,
    tackles: 0,
    possessionTicks: 0,
    corners: 0,
    throwIns: 0,
    goalKicks: 0,
  };
}

export interface MatchOptions {
  seed: number;
  halfLength?: number;
  formations?: [FormationId, FormationId];
  /** Which team kicks off the first half. Defaults to a seeded coin toss. */
  firstKickoff?: TeamIndex;
}

export function createMatch(home: TeamData, away: TeamData, opts: MatchOptions): MatchState {
  const config: MatchConfig = { seed: opts.seed, halfLength: opts.halfLength ?? DEFAULT_HALF_LENGTH };
  const rng = createRng(opts.seed);
  const formations = opts.formations ?? ['4-4-2', '4-4-2'];
  const players: PlayerState[] = [];
  [home, away].forEach((team, ti) => {
    for (let slot = 0; slot < 11; slot++) {
      players.push({
        id: ti * 11 + slot,
        team: ti as TeamIndex,
        slot,
        data: team.squad[slot],
        pos: { x: 0, y: 0 },
        vel: { x: 0, y: 0 },
        facing: { x: 1, y: 0 },
        target: { x: 0, y: 0 },
        urgency: 0,
        cooldown: 0,
        decisionTimer: 0,
        dribbleDir: { x: ti === 0 ? 1 : -1, y: 0 },
      });
    }
  });
  const firstKickoff: TeamIndex = opts.firstKickoff ?? (nextFloat(rng) < 0.5 ? 0 : 1);
  const s: MatchState = {
    config,
    tick: 0,
    half: 1,
    clock: 0,
    phase: 'kickoff',
    phaseTimer: 0,
    restart: null,
    passOnly: null,
    teams: [
      { data: home, formation: formations[0], score: 0, stats: emptyStats() },
      { data: away, formation: formations[1], score: 0, stats: emptyStats() },
    ],
    players,
    ball: {
      pos: { x: 0, y: 0, z: 0 },
      vel: { x: 0, y: 0, z: 0 },
      owner: null,
      held: false,
      lastTouch: null,
      lastTeam: null,
      passBy: null,
      shotBy: null,
      intendedReceiver: null,
    },
    rng,
    possessionTeam: firstKickoff,
    tackleGrace: 0,
    firstKickoff,
    events: [],
    pendingCommands: [],
    commandLog: [],
    hash: HASH_SEED,
  };
  setupKickoff(s, firstKickoff, []);
  return s;
}

/** Queue a command. It's applied at the start of the step whose tick matches (or the next one). */
export function queueCommand(s: MatchState, cmd: MatchCommand): void {
  const c = { ...cmd, tick: Math.max(cmd.tick, s.tick) };
  let i = s.pendingCommands.length;
  while (i > 0 && s.pendingCommands[i - 1].tick > c.tick) i--;
  s.pendingCommands.splice(i, 0, c);
}

function applyCommands(s: MatchState, out: MatchEvent[]): void {
  while (s.pendingCommands.length > 0 && s.pendingCommands[0].tick <= s.tick) {
    const c = s.pendingCommands.shift() as MatchCommand;
    if (c.type === 'formation') {
      s.teams[c.team].formation = c.formation;
      pushEvent(s, out, 'formation', s.teams[c.team].data.name + ' switch to ' + c.formation, c.team);
    }
    s.commandLog.push({ ...c, tick: s.tick });
  }
}

/** Advance the match by one fixed step (DT). Returns the events that happened in this step. */
export function stepMatch(s: MatchState): MatchEvent[] {
  const out: MatchEvent[] = [];
  if (s.phase === 'fulltime') return out;
  applyCommands(s, out);
  for (const p of s.players) p.cooldown = Math.max(0, p.cooldown - DT);
  s.tackleGrace = Math.max(0, s.tackleGrace - DT);

  switch (s.phase) {
    case 'play':
      stepPlay(s, out);
      break;
    case 'kickoff':
      s.phaseTimer -= DT;
      if (s.phaseTimer <= 0) executeRestart(s);
      break;
    case 'dead': {
      updateTargets(s);
      const r = s.restart;
      if (r && r.taker >= 0) {
        const t = s.players[r.taker];
        t.target = { ...r.spot };
        t.urgency = 1;
      }
      movePlayers(s);
      s.phaseTimer -= DT;
      if (s.phaseTimer <= 0 && r) {
        if (r.type === 'kickoff') setupKickoff(s, r.team, out);
        else executeRestart(s);
      }
      break;
    }
    case 'halftime':
      s.phaseTimer -= DT;
      if (s.phaseTimer <= 0) startSecondHalf(s, out);
      break;
  }

  if ((s.phase as string) !== 'halftime' && (s.phase as string) !== 'fulltime') {
    s.clock += DT;
    if (s.clock >= s.config.halfLength - 1e-9) endHalf(s, out);
  }
  s.tick++;
  if (s.tick % HASH_INTERVAL === 0 || (s.phase as string) === 'fulltime') s.hash = mixInt(s.hash, hashState(s));
  return out;
}

function stepPlay(s: MatchState, out: MatchEvent[]): void {
  const b = s.ball;
  updateTargets(s);
  if (b.owner !== null) carrierAct(s, s.players[b.owner], out);
  movePlayers(s);

  if (b.owner !== null) {
    const p = s.players[b.owner];
    // The ball sits a step ahead in the direction the carrier is taking it. MVP simplification:
    // a carrier never runs the ball out of play; it only goes out when it's loose.
    const dd = s.ball.held ? p.facing : p.dribbleDir;
    b.pos.x = p.pos.x + dd.x * DRIBBLE_OFFSET;
    b.pos.y = clamp(p.pos.y + dd.y * DRIBBLE_OFFSET, -HALF_Y + 0.05, HALF_Y - 0.05);
    if (Math.abs(b.pos.y) > GOAL_HALF_WIDTH - BALL_RADIUS) b.pos.x = clamp(b.pos.x, -HALF_X + 0.05, HALF_X - 0.05);
    b.pos.z = 0;
    b.vel = { x: p.vel.x, y: p.vel.y, z: 0 };
    s.teams[p.team].stats.possessionTicks++;
    const line = checkBoundaries(b.pos);
    if (line) {
      if (line.kind === 'goal') awardGoal(s, line.side, out);
      else awardOut(s, line, out);
      return;
    }
    tackles(s);
    return;
  }

  const h = DT / BALL_SUBSTEPS;
  for (let i = 0; i < BALL_SUBSTEPS; i++) {
    stepBall(b, h);
    const line = checkBoundaries(b.pos);
    if (line) {
      if (line.kind === 'goal') awardGoal(s, line.side, out);
      else awardOut(s, line, out);
      return;
    }
    resolveLooseBall(s, out);
    if (b.owner !== null) return;
  }
}

/** Defenders next to the carrier try to win the ball, rating against rating. Fouls come later. */
function tackles(s: MatchState): void {
  const b = s.ball;
  if (b.owner === null || b.held || s.passOnly === b.owner || s.tackleGrace > 0) return;
  const carrier = s.players[b.owner];
  for (const p of s.players) {
    if (p.team === carrier.team || p.cooldown > 0) continue;
    if (dist(p.pos, carrier.pos) > TACKLE_RANGE) continue;
    // Keepers smother with their keeping rating.
    const tackling = p.slot === 0 ? p.data.ratings.keeping : p.data.ratings.tackling;
    const chance = clamp(0.38 + (tackling - carrier.data.ratings.dribbling) / 150, 0.12, 0.7);
    if (nextFloat(s.rng) >= chance) {
      p.cooldown = 1.6;
      continue;
    }
    s.teams[p.team].stats.tackles++;
    carrier.cooldown = 0.7;
    p.cooldown = 0.25;
    if (nextFloat(s.rng) < 0.55) {
      gainPossession(s, p);
    } else {
      const dx = carrier.pos.x - p.pos.x;
      const dy = carrier.pos.y - p.pos.y;
      const d = len(dx, dy) || 1;
      b.owner = null;
      b.vel = { x: (dx / d) * 4 + nextNoise(s.rng) * 2, y: (dy / d) * 4 + nextNoise(s.rng) * 2, z: 0 };
      b.lastTouch = p.id;
      b.lastTeam = p.team;
      b.passBy = null;
      b.shotBy = null;
      b.intendedReceiver = null;
    }
    return;
  }
}

function isShotAt(s: MatchState, team: TeamIndex): boolean {
  const b = s.ball;
  return b.shotBy !== null && s.players[b.shotBy].team !== team;
}

/** Someone close enough to a free ball tries to control it (or save it, for a keeper). */
function resolveLooseBall(s: MatchState, out: MatchEvent[]): void {
  const b = s.ball;
  let best: PlayerState | null = null;
  let bestD = Infinity;
  let bestReach = 0;
  for (const p of s.players) {
    if (p.cooldown > 0) continue;
    const keeperZone = p.slot === 0 && inPenaltyArea(p.pos, ownGoalSide(s, p.team));
    const reach = keeperZone ? (isShotAt(s, p.team) ? 1.2 + (p.data.ratings.keeping / 99) * 1.9 : 1.2) : CONTROL_RADIUS;
    const height = keeperZone ? 2.6 : CONTROL_HEIGHT;
    const d = dist(p.pos, b.pos);
    if (d < reach && b.pos.z < height && d < bestD) {
      best = p;
      bestD = d;
      bestReach = reach;
    }
  }
  if (!best) return;
  const p = best;
  const speed = Math.sqrt(b.vel.x * b.vel.x + b.vel.y * b.vel.y + b.vel.z * b.vel.z);

  if (p.slot === 0 && bestReach > CONTROL_RADIUS && isShotAt(s, p.team)) {
    const save = clamp(
      0.75 + (p.data.ratings.keeping / 99) * 0.4 - Math.max(0, speed - 22) * 0.02 - (bestD / bestReach) * 0.2,
      0.05,
      0.97,
    );
    if (nextFloat(s.rng) < save) {
      const st = s.teams[p.team].stats;
      st.saves++;
      if (s.ball.shotBy !== null) s.teams[s.players[s.ball.shotBy].team].stats.onTarget++;
      pushEvent(s, out, 'save', 'Save by ' + p.data.name, p.team, p.id);
      if (speed < 17) {
        gainPossession(s, p);
      } else {
        // Parry: knock it back out and wide.
        b.vel = { x: -b.vel.x * 0.3, y: b.vel.y * 0.3 + nextNoise(s.rng) * 4, z: 1 + nextFloat(s.rng) * 2 };
        b.lastTouch = p.id;
        b.lastTeam = p.team;
        b.shotBy = null;
        b.passBy = null;
        p.cooldown = 0.5;
      }
    } else {
      p.cooldown = 1;
    }
    return;
  }

  let control = speed < 12 ? 0.95 : speed < 18 ? 0.85 : 0.55;
  if (b.lastTeam !== null && b.lastTeam !== p.team) control *= 0.7 + 0.3 * (p.data.ratings.tackling / 99);
  if (b.pos.z > 0.5) control *= 0.8;
  if (nextFloat(s.rng) < control) {
    gainPossession(s, p);
    return;
  }
  // Miscontrol: the ball deflects off them.
  b.vel = {
    x: b.vel.x * 0.35 + nextNoise(s.rng) * 2,
    y: b.vel.y * 0.35 + nextNoise(s.rng) * 2,
    z: Math.max(0, b.vel.z * 0.3),
  };
  b.lastTouch = p.id;
  b.lastTeam = p.team;
  b.passBy = null;
  b.shotBy = null;
  p.cooldown = 0.3;
}

/** Small object wrapper used by the browser view. */
export class MatchSim {
  readonly state: MatchState;

  constructor(home: TeamData, away: TeamData, opts: MatchOptions) {
    this.state = createMatch(home, away, opts);
  }

  step(): MatchEvent[] {
    return stepMatch(this.state);
  }

  queueCommand(cmd: MatchCommand): void {
    queueCommand(this.state, cmd);
  }

  get finished(): boolean {
    return this.state.phase === 'fulltime';
  }
}
