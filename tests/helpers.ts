import { TEAMS } from '../src/data/league';
import { createMatch } from '../src/sim/sim';
import type { MatchOptions } from '../src/sim/sim';
import type { MatchState } from '../src/sim/types';

export function newMatch(opts: Partial<MatchOptions> = {}): MatchState {
  return createMatch(TEAMS[0], TEAMS[1], { seed: 1, halfLength: 120, firstKickoff: 0, ...opts });
}

/** Put the match into open play with a free ball and nobody able to touch it for a while. */
export function freeBall(s: MatchState, pos: { x: number; y: number; z: number }, vel: { x: number; y: number; z: number }, lastTouch: number): void {
  s.phase = 'play';
  s.restart = null;
  s.passOnly = null;
  for (const p of s.players) p.cooldown = 10;
  const b = s.ball;
  b.pos = { ...pos };
  b.vel = { ...vel };
  b.owner = null;
  b.held = false;
  b.lastTouch = lastTouch;
  b.lastTeam = s.players[lastTouch].team;
  b.passBy = null;
  b.shotBy = null;
  b.intendedReceiver = null;
}
