import { nextFloat } from './rng';
import { attackDir, inPenaltyArea, ownGoalSide } from './rules';
import type { MatchState, PlayerState } from './types';

/** Give the ball to a player and do the bookkeeping (pass completion, possession, first-touch delay). */
export function gainPossession(s: MatchState, p: PlayerState): void {
  const b = s.ball;
  if (b.passBy !== null && b.passBy !== p.id && s.players[b.passBy].team === p.team) {
    s.teams[p.team].stats.passesCompleted++;
  }
  b.owner = p.id;
  b.lastTouch = p.id;
  b.lastTeam = p.team;
  b.passBy = null;
  b.shotBy = null;
  b.intendedReceiver = null;
  b.pos.z = 0;
  b.vel = { x: p.vel.x, y: p.vel.y, z: 0 };
  if (s.possessionTeam !== p.team) s.tackleGrace = 1;
  s.possessionTeam = p.team;
  // Start by carrying it straight at the opponent's goal; decide.ts steers from there.
  p.dribbleDir = { x: attackDir(s, p.team), y: 0 };
  s.passOnly = null;
  const keeperHands = p.slot === 0 && inPenaltyArea(p.pos, ownGoalSide(s, p.team));
  b.held = keeperHands;
  p.decisionTimer = keeperHands ? 1 + nextFloat(s.rng) : 0.15 + nextFloat(s.rng) * 0.25;
}
