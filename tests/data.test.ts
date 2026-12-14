import { describe, expect, it } from 'vitest';
import { TEAMS, findTeam } from '../src/data/league';
import { FORMATIONS, FORMATION_IDS } from '../src/sim/formations';

describe('league data', () => {
  it('every team has a valid 16-player squad', () => {
    expect(TEAMS.length).toBeGreaterThanOrEqual(4);
    for (const t of TEAMS) {
      expect(t.squad).toHaveLength(16);
      const xi = t.squad.slice(0, 11).map((p) => p.role);
      expect(xi).toEqual(['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW']);
      const numbers = new Set(t.squad.map((p) => p.number));
      expect(numbers.size).toBe(16);
      for (const p of t.squad) {
        for (const v of Object.values(p.ratings)) {
          expect(v).toBeGreaterThanOrEqual(1);
          expect(v).toBeLessThanOrEqual(99);
        }
      }
    }
    expect(new Set(TEAMS.map((t) => t.id)).size).toBe(TEAMS.length);
    expect(findTeam('LAG')?.name).toBe('Lagoon City FC');
    expect(findTeam('nope')).toBeUndefined();
  });
});

describe('formations', () => {
  it('have 11 slots, a keeper first, and four defenders', () => {
    for (const id of FORMATION_IDS) {
      const f = FORMATIONS[id];
      expect(f).toHaveLength(11);
      expect(f[0].role).toBe('GK');
      expect(f.filter((s) => s.role === 'DF')).toHaveLength(4);
      for (const s of f) {
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.x).toBeLessThanOrEqual(1);
        expect(Math.abs(s.y)).toBeLessThanOrEqual(1);
      }
    }
    expect(FORMATIONS['4-3-3'].filter((s) => s.role === 'FW')).toHaveLength(3);
    expect(FORMATIONS['4-4-2'].filter((s) => s.role === 'FW')).toHaveLength(2);
  });
});
