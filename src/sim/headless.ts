import { hashHex } from './hash';
import { createMatch, queueCommand, stepMatch } from './sim';
import type { FormationId, MatchCommand, MatchEvent, TeamData, TeamStats } from './types';

export interface SimulateOptions {
  seed: number;
  halfLength?: number;
  formations?: [FormationId, FormationId];
  commands?: MatchCommand[];
}

export interface MatchResult {
  home: string;
  away: string;
  score: [number, number];
  stats: [TeamStats, TeamStats];
  hash: string;
  ticks: number;
  events: MatchEvent[];
}

/** Play a whole match with no rendering. Same inputs always give the same result and hash. */
export function simulateMatch(home: TeamData, away: TeamData, opts: SimulateOptions): MatchResult {
  const s = createMatch(home, away, opts);
  for (const c of opts.commands ?? []) queueCommand(s, c);
  // Hard cap so a bug can't hang a batch run.
  const maxTicks = Math.ceil(((s.config.halfLength * 2 + 120) / (1 / 20)) * 1.5);
  while (s.phase !== 'fulltime' && s.tick < maxTicks) stepMatch(s);
  return {
    home: home.id,
    away: away.id,
    score: [s.teams[0].score, s.teams[1].score],
    stats: [s.teams[0].stats, s.teams[1].stats],
    hash: hashHex(s.hash),
    ticks: s.tick,
    events: s.events,
  };
}

export interface Summary {
  matches: number;
  goalsPerMatch: number;
  homeGoals: number;
  awayGoals: number;
  homeWinPct: number;
  drawPct: number;
  awayWinPct: number;
  shotsPerTeam: number;
  onTargetPct: number;
  goalsPerShot: number;
  passesPerTeam: number;
  passCompletionPct: number;
  homePossessionPct: number;
  savesPerTeam: number;
  cornersPerTeam: number;
  throwInsPerTeam: number;
  tacklesPerTeam: number;
  scorelines: [string, number][];
}

export function summarize(results: MatchResult[]): Summary {
  const n = results.length || 1;
  let goals = 0;
  let hg = 0;
  let ag = 0;
  let hw = 0;
  let dr = 0;
  let shots = 0;
  let onT = 0;
  let passes = 0;
  let done = 0;
  let homePoss = 0;
  let saves = 0;
  let corners = 0;
  let throws = 0;
  let tackles = 0;
  const lines = new Map<string, number>();
  for (const r of results) {
    const [h, a] = r.score;
    goals += h + a;
    hg += h;
    ag += a;
    if (h > a) hw++;
    else if (h === a) dr++;
    const key = h + '-' + a;
    lines.set(key, (lines.get(key) ?? 0) + 1);
    const total = r.stats[0].possessionTicks + r.stats[1].possessionTicks;
    homePoss += total > 0 ? r.stats[0].possessionTicks / total : 0.5;
    for (const t of r.stats) {
      shots += t.shots;
      onT += t.onTarget;
      passes += t.passes;
      done += t.passesCompleted;
      saves += t.saves;
      corners += t.corners;
      throws += t.throwIns;
      tackles += t.tackles;
    }
  }
  const scorelines = [...lines.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 8);
  return {
    matches: results.length,
    goalsPerMatch: goals / n,
    homeGoals: hg / n,
    awayGoals: ag / n,
    homeWinPct: (100 * hw) / n,
    drawPct: (100 * dr) / n,
    awayWinPct: (100 * (results.length - hw - dr)) / n,
    shotsPerTeam: shots / (2 * n),
    onTargetPct: shots > 0 ? (100 * onT) / shots : 0,
    goalsPerShot: shots > 0 ? goals / shots : 0,
    passesPerTeam: passes / (2 * n),
    passCompletionPct: passes > 0 ? (100 * done) / passes : 0,
    homePossessionPct: (100 * homePoss) / n,
    savesPerTeam: saves / (2 * n),
    cornersPerTeam: corners / (2 * n),
    throwInsPerTeam: throws / (2 * n),
    tacklesPerTeam: tackles / (2 * n),
    scorelines,
  };
}
