import { describe, expect, it } from 'vitest';
import { TEAMS } from '../src/data/league';
import { HALF_X, HALF_Y } from '../src/sim/constants';
import { simulateMatch, summarize } from '../src/sim/headless';
import { hashHex, hashState } from '../src/sim/hash';
import { createMatch, queueCommand, stepMatch } from '../src/sim/sim';

const SHORT = 300; // 5-minute halves keep the suite quick

describe('determinism', () => {
  it('same seed and inputs give the same result and replay hash', () => {
    const a = simulateMatch(TEAMS[0], TEAMS[1], { seed: 11, halfLength: SHORT });
    const b = simulateMatch(TEAMS[0], TEAMS[1], { seed: 11, halfLength: SHORT });
    expect(a.hash).toBe(b.hash);
    expect(a.score).toEqual(b.score);
    expect(a.stats).toEqual(b.stats);
    expect(a.events).toEqual(b.events);
  });

  it('different seeds give different matches', () => {
    const hashes = new Set([1, 2, 3, 4].map((seed) => simulateMatch(TEAMS[0], TEAMS[1], { seed, halfLength: SHORT }).hash));
    expect(hashes.size).toBe(4);
  });

  it('a formation change is part of the replay: reproducible, and it changes the match', () => {
    const cmd = { tick: 1500, team: 0 as const, type: 'formation' as const, formation: '4-3-3' as const };
    const base = simulateMatch(TEAMS[0], TEAMS[1], { seed: 5, halfLength: SHORT });
    const a = simulateMatch(TEAMS[0], TEAMS[1], { seed: 5, halfLength: SHORT, commands: [cmd] });
    const b = simulateMatch(TEAMS[0], TEAMS[1], { seed: 5, halfLength: SHORT, commands: [cmd] });
    expect(a.hash).toBe(b.hash);
    expect(a.hash).not.toBe(base.hash);
    expect(a.events.some((e) => e.type === 'formation' && e.tick === 1500)).toBe(true);
  });

  it('the state hash only depends on state', () => {
    const s1 = createMatch(TEAMS[2], TEAMS[3], { seed: 3, halfLength: SHORT });
    const s2 = createMatch(TEAMS[2], TEAMS[3], { seed: 3, halfLength: SHORT });
    for (let i = 0; i < 400; i++) {
      stepMatch(s1);
      stepMatch(s2);
    }
    expect(hashHex(hashState(s1))).toBe(hashHex(hashState(s2)));
    stepMatch(s1);
    expect(hashState(s1)).not.toBe(hashState(s2));
  });
});

describe('match flow', () => {
  it('sets up 22 players, 11 a side, keeper in slot 0', () => {
    const s = createMatch(TEAMS[0], TEAMS[1], { seed: 1 });
    expect(s.players).toHaveLength(22);
    expect(s.players.filter((p) => p.team === 0)).toHaveLength(11);
    expect(s.players[0].data.role).toBe('GK');
    expect(s.players[11].data.role).toBe('GK');
    expect(s.config.halfLength).toBe(45 * 60);
  });

  it('the score only changes through goal events, which all come from play', () => {
    const s = createMatch(TEAMS[1], TEAMS[2], { seed: 21, halfLength: 400 });
    let last = 0;
    let goals = 0;
    while (s.phase !== 'fulltime') {
      const ev = stepMatch(s);
      const total = s.teams[0].score + s.teams[1].score;
      const g = ev.filter((e) => e.type === 'goal');
      goals += g.length;
      expect(total - last).toBe(g.length);
      for (const e of g) expect(e.player).toBeTypeOf('number');
      last = total;
      for (const p of s.players) {
        expect(Math.abs(p.pos.x)).toBeLessThanOrEqual(HALF_X + 2);
        expect(Math.abs(p.pos.y)).toBeLessThanOrEqual(HALF_Y + 2);
        expect(Number.isFinite(p.pos.x) && Number.isFinite(p.pos.y)).toBe(true);
      }
    }
    expect(goals).toBe(s.teams[0].stats.goals + s.teams[1].stats.goals);
  });

  it('a match has passes, shots, possession for both sides and ends at full time', () => {
    const r = simulateMatch(TEAMS[0], TEAMS[3], { seed: 8, halfLength: 900 });
    expect(r.events.at(-1)?.type).toBe('fulltime');
    for (const t of r.stats) {
      expect(t.passes).toBeGreaterThan(20);
      expect(t.passesCompleted).toBeLessThanOrEqual(t.passes);
      expect(t.possessionTicks).toBeGreaterThan(0);
    }
    expect(r.stats[0].shots + r.stats[1].shots).toBeGreaterThan(0);
  });

  it('queued commands apply at their tick', () => {
    const s = createMatch(TEAMS[0], TEAMS[1], { seed: 2, halfLength: SHORT });
    queueCommand(s, { tick: 10, team: 1, type: 'formation', formation: '4-3-3' });
    for (let i = 0; i < 10; i++) stepMatch(s);
    expect(s.teams[1].formation).toBe('4-4-2');
    stepMatch(s);
    expect(s.teams[1].formation).toBe('4-3-3');
    expect(s.commandLog).toEqual([{ tick: 10, team: 1, type: 'formation', formation: '4-3-3' }]);
  });

  it('summarize averages a batch', () => {
    const rs = [1, 2, 3].map((seed) => simulateMatch(TEAMS[0], TEAMS[1], { seed, halfLength: 120 }));
    const sum = summarize(rs);
    expect(sum.matches).toBe(3);
    const goals = rs.reduce((a, r) => a + r.score[0] + r.score[1], 0);
    expect(sum.goalsPerMatch).toBeCloseTo(goals / 3, 9);
    expect(sum.homeWinPct + sum.drawPct + sum.awayWinPct).toBeCloseTo(100, 9);
  });
});
