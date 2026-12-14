import { FORMATION_IDS } from './formations';
import type { MatchState, Phase } from './types';

// FNV-1a over quantised state. Positions are rounded to millimetres so the hash reflects
// gameplay, not the last bits of a float.
const PRIME = 0x01000193;
export const HASH_SEED = 0x811c9dc5;
const PHASES: Phase[] = ['kickoff', 'play', 'dead', 'halftime', 'fulltime'];

export function mixInt(h: number, n: number): number {
  let x = h >>> 0;
  const v = n | 0;
  for (let i = 0; i < 32; i += 8) {
    x ^= (v >>> i) & 0xff;
    x = Math.imul(x, PRIME) >>> 0;
  }
  return x;
}

function q(v: number): number {
  return Math.round(v * 1000);
}

export function hashState(s: MatchState): number {
  let h = HASH_SEED;
  h = mixInt(h, s.tick);
  h = mixInt(h, s.half);
  h = mixInt(h, PHASES.indexOf(s.phase));
  for (const t of s.teams) {
    h = mixInt(h, t.score);
    h = mixInt(h, FORMATION_IDS.indexOf(t.formation));
  }
  const b = s.ball;
  h = mixInt(h, q(b.pos.x));
  h = mixInt(h, q(b.pos.y));
  h = mixInt(h, q(b.pos.z));
  h = mixInt(h, q(b.vel.x));
  h = mixInt(h, q(b.vel.y));
  h = mixInt(h, q(b.vel.z));
  h = mixInt(h, b.owner ?? -1);
  h = mixInt(h, s.rng.seed);
  h = mixInt(h, q(s.tackleGrace));
  for (const p of s.players) {
    h = mixInt(h, q(p.pos.x));
    h = mixInt(h, q(p.pos.y));
    h = mixInt(h, q(p.vel.x));
    h = mixInt(h, q(p.vel.y));
  }
  return h;
}

export function hashHex(h: number): string {
  return (h >>> 0).toString(16).padStart(8, '0');
}
