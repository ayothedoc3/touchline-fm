import { describe, expect, it } from 'vitest';
import { DT, GOAL_HALF_WIDTH, GOAL_HEIGHT, HALF_X, HALF_Y } from '../src/sim/constants';
import { attackDir, checkBoundaries, displayMinute, matchMinute } from '../src/sim/rules';
import { stepMatch } from '../src/sim/sim';
import type { MatchEvent, MatchState } from '../src/sim/types';
import { freeBall, newMatch } from './helpers';

function stepUntil(s: MatchState, pred: (e: MatchEvent[]) => boolean, max = 2000): MatchEvent[] {
  for (let i = 0; i < max; i++) {
    const ev = stepMatch(s);
    if (pred(ev)) return ev;
  }
  throw new Error('condition not reached');
}

describe('boundaries', () => {
  it('detects goals, misses over the bar or wide, and touchline outs', () => {
    expect(checkBoundaries({ x: 10, y: 5, z: 0 })).toBeNull();
    expect(checkBoundaries({ x: HALF_X + 0.2, y: 0, z: 1 })).toEqual({ kind: 'goal', side: 1 });
    expect(checkBoundaries({ x: -HALF_X - 0.2, y: 2, z: 0 })).toEqual({ kind: 'goal', side: -1 });
    expect(checkBoundaries({ x: HALF_X + 0.2, y: GOAL_HALF_WIDTH + 0.5, z: 0 })).toEqual({ kind: 'goalline', side: 1 });
    expect(checkBoundaries({ x: HALF_X + 0.2, y: 0, z: GOAL_HEIGHT + 0.1 })).toEqual({ kind: 'goalline', side: 1 });
    expect(checkBoundaries({ x: 0, y: -HALF_Y - 0.2, z: 0 })).toEqual({ kind: 'touchline', side: -1 });
  });

  it('the whole ball must cross the line', () => {
    expect(checkBoundaries({ x: HALF_X + 0.05, y: 0, z: 0 })).toBeNull();
    expect(checkBoundaries({ x: 0, y: HALF_Y + 0.05, z: 0 })).toBeNull();
  });
});

describe('ends and clock', () => {
  it('teams attack opposite ways and swap at half time', () => {
    expect(attackDir({ half: 1 }, 0)).toBe(1);
    expect(attackDir({ half: 1 }, 1)).toBe(-1);
    expect(attackDir({ half: 2 }, 0)).toBe(-1);
    expect(attackDir({ half: 2 }, 1)).toBe(1);
  });

  it('scales short halves to 45-minute match minutes', () => {
    const cfg = { seed: 1, halfLength: 600 };
    expect(matchMinute({ half: 1, clock: 300, config: cfg })).toBe(22.5);
    expect(matchMinute({ half: 2, clock: 0, config: cfg })).toBe(45);
    expect(displayMinute({ half: 1, clock: 0, config: cfg })).toBe(1);
    expect(displayMinute({ half: 2, clock: 600, config: cfg })).toBe(90);
  });

  it('plays two halves, swaps kick-off and stops at full time', () => {
    const s = newMatch({ halfLength: 60, firstKickoff: 0 });
    expect(s.restart?.team).toBe(0);
    stepUntil(s, (ev) => ev.some((e) => e.type === 'halftime'));
    expect(s.phase).toBe('halftime');
    expect(s.half).toBe(1);
    const ko = stepUntil(s, (ev) => ev.some((e) => e.type === 'kickoff'));
    expect(ko.find((e) => e.type === 'kickoff')?.team).toBe(1);
    expect(s.half).toBe(2);
    expect(s.clock).toBeCloseTo(DT, 12); // the kick-off step itself is on the clock
    stepUntil(s, (ev) => ev.some((e) => e.type === 'fulltime'));
    expect(s.phase).toBe('fulltime');
    const tick = s.tick;
    expect(stepMatch(s)).toEqual([]);
    expect(s.tick).toBe(tick);
    expect(s.events.filter((e) => e.type === 'halftime')).toHaveLength(1);
    expect(s.events.filter((e) => e.type === 'fulltime')).toHaveLength(1);
  });

  it('the clock advances by DT per step in play', () => {
    const s = newMatch();
    const c = s.clock;
    stepMatch(s);
    expect(s.clock).toBeCloseTo(c + DT, 12);
  });
});

describe('goals and restarts', () => {
  it('a ball into the net scores for the attacking team, then the other team kicks off', () => {
    const s = newMatch();
    const scorer = s.players[9]; // home forward; home attacks +x in the first half
    freeBall(s, { x: HALF_X - 2, y: 0.5, z: 0.3 }, { x: 25, y: 0, z: 0 }, scorer.id);
    const ev = stepUntil(s, (e) => e.some((x) => x.type === 'goal'), 20);
    expect(s.teams[0].score).toBe(1);
    expect(s.teams[1].score).toBe(0);
    const goal = ev.find((e) => e.type === 'goal');
    expect(goal?.team).toBe(0);
    expect(goal?.player).toBe(scorer.id);
    expect(s.phase).toBe('dead');
    const ko = stepUntil(s, (e) => e.some((x) => x.type === 'kickoff'), 200);
    expect(ko.find((e) => e.type === 'kickoff')?.team).toBe(1);
    expect(s.ball.pos.x).toBe(0);
    expect(s.ball.pos.y).toBe(0);
  });

  it('an own goal counts for the other team', () => {
    const s = newMatch();
    const defender = s.players[12]; // away defender, defending the +x goal in the first half
    freeBall(s, { x: HALF_X - 2, y: -1, z: 0 }, { x: 20, y: 0, z: 0 }, defender.id);
    const ev = stepUntil(s, (e) => e.some((x) => x.type === 'goal'), 20);
    expect(s.teams[0].score).toBe(1);
    expect(ev.find((e) => e.type === 'goal')?.text).toContain('own goal');
  });

  it('a wide shot is not a goal', () => {
    const s = newMatch();
    freeBall(s, { x: HALF_X - 2, y: GOAL_HALF_WIDTH + 1, z: 0 }, { x: 20, y: 0, z: 0 }, 9);
    stepUntil(s, (e) => e.some((x) => x.type === 'goalkick'), 20);
    expect(s.teams[0].score + s.teams[1].score).toBe(0);
    expect(s.restart?.type).toBe('goalkick');
    expect(s.restart?.team).toBe(1);
    expect(s.players[s.restart?.taker ?? -1].slot).toBe(0);
  });

  it('defenders putting it behind their own line gives a corner', () => {
    const s = newMatch();
    freeBall(s, { x: HALF_X - 2, y: 10, z: 0 }, { x: 20, y: 0, z: 0 }, 12);
    stepUntil(s, (e) => e.some((x) => x.type === 'corner'), 20);
    expect(s.restart?.team).toBe(0);
  });

  it('over the touchline gives a throw-in to the other team, taken from the line', () => {
    const s = newMatch();
    freeBall(s, { x: 5, y: HALF_Y - 1, z: 0 }, { x: 0, y: 10, z: 0 }, 3);
    stepUntil(s, (e) => e.some((x) => x.type === 'throwin'), 20);
    const r = s.restart;
    expect(r?.team).toBe(1);
    expect(Math.abs(r?.spot.y ?? 0)).toBe(HALF_Y);
    stepUntil(s, () => s.phase === 'play', 100);
    expect(s.ball.owner).toBe(r?.taker);
    expect(s.passOnly).toBe(r?.taker);
  });

  it('nobody touches the ball during a restart pause', () => {
    const s = newMatch();
    freeBall(s, { x: 5, y: HALF_Y - 1, z: 0 }, { x: 0, y: 10, z: 0 }, 3);
    stepUntil(s, (e) => e.some((x) => x.type === 'throwin'), 20);
    const spot = { ...s.ball.pos };
    while (s.phase === 'dead') {
      expect(s.ball.owner).toBeNull();
      expect(s.ball.pos).toEqual(spot);
      stepMatch(s);
    }
  });
});
