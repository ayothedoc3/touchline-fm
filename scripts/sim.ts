// Headless batch runner: npm run sim -- --matches 100 --seed 1
// Options: --matches N, --seed S, --half MINUTES, --home ID, --away ID, --fh 4-4-2, --fa 4-3-3, --json
import { TEAMS, findTeam } from '../src/data/league';
import { isFormationId } from '../src/sim/formations';
import { simulateMatch, summarize } from '../src/sim/headless';
import type { MatchResult } from '../src/sim/headless';
import type { FormationId, TeamData } from '../src/sim/types';

declare const process: { argv: string[]; exit(code: number): never };

const argv = process.argv.slice(2);
function arg(name: string): string | undefined {
  const i = argv.indexOf('--' + name);
  return i >= 0 ? argv[i + 1] : undefined;
}
function num(name: string, def: number): number {
  const v = Number(arg(name) ?? def);
  return Number.isFinite(v) ? v : def;
}

const matches = Math.max(1, Math.floor(num('matches', 100)));
const seed = Math.floor(num('seed', 1));
const halfMinutes = num('half', 45);
const fh = arg('fh');
const fa = arg('fa');
if ((fh && !isFormationId(fh)) || (fa && !isFormationId(fa))) {
  console.error('Unknown formation. Use 4-4-2 or 4-3-3.');
  process.exit(1);
}
const formations: [FormationId, FormationId] = [(fh as FormationId) ?? '4-4-2', (fa as FormationId) ?? '4-4-2'];
const fixedHome = findTeam(arg('home'));
const fixedAway = findTeam(arg('away'));

// Without --home/--away, rotate through every ordered pairing of the league's teams.
const pairs: [TeamData, TeamData][] = [];
for (const h of TEAMS) for (const a of TEAMS) if (h !== a) pairs.push([h, a]);

const t0 = performance.now();
const results: MatchResult[] = [];
for (let i = 0; i < matches; i++) {
  const [h, a] = fixedHome && fixedAway ? [fixedHome, fixedAway] : pairs[i % pairs.length];
  results.push(simulateMatch(h, a, { seed: seed + i, halfLength: halfMinutes * 60, formations }));
}
const secs = (performance.now() - t0) / 1000;
const sum = summarize(results);

if (argv.includes('--json')) {
  console.log(JSON.stringify({ seed, halfMinutes, formations, ...sum, seconds: secs }, null, 2));
} else {
  const f = (v: number, d = 2) => v.toFixed(d);
  console.log('Touchline FM headless sim');
  console.log('  matches ' + sum.matches + ', seeds ' + seed + '..' + (seed + matches - 1) + ', ' + halfMinutes + ' min halves, ' + formations[0] + ' vs ' + formations[1]);
  console.log('  time ' + f(secs, 1) + ' s (' + f((secs * 1000) / matches, 0) + ' ms per match)');
  console.log('');
  console.log('  goals per match      ' + f(sum.goalsPerMatch) + '  (home ' + f(sum.homeGoals) + ', away ' + f(sum.awayGoals) + ')');
  console.log('  home / draw / away   ' + f(sum.homeWinPct, 1) + '% / ' + f(sum.drawPct, 1) + '% / ' + f(sum.awayWinPct, 1) + '%');
  console.log('  shots per team       ' + f(sum.shotsPerTeam, 1) + '  (' + f(sum.onTargetPct, 1) + '% on target, ' + f(sum.goalsPerShot, 3) + ' goals per shot)');
  console.log('  passes per team      ' + f(sum.passesPerTeam, 0) + '  (' + f(sum.passCompletionPct, 1) + '% completed)');
  console.log('  home possession      ' + f(sum.homePossessionPct, 1) + '%');
  console.log('  saves per team       ' + f(sum.savesPerTeam, 1));
  console.log('  tackles per team     ' + f(sum.tacklesPerTeam, 1));
  console.log('  corners per team     ' + f(sum.cornersPerTeam, 1) + ', throw-ins per team ' + f(sum.throwInsPerTeam, 1));
  console.log('  common scorelines    ' + sum.scorelines.map(([k, c]) => k + ' x' + c).join(', '));
}
