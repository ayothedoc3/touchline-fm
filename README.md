# Touchline FM

An early-stage football manager game in TypeScript and Three.js, built around a match engine
that actually plays the match: 22 players and a ball, simulated step by step from a seed.
Set in a made-up league (the **Amber Coast League**) with fictional clubs and players.

This is an MVP base, not a finished game. You can watch a full match on a simple 3D pitch,
switch formations live, and batch-simulate matches headlessly. The match engine's behaviour is
placeholder-level and uncalibrated. The staged plan from here to a complete game is in
[ROADMAP.md](ROADMAP.md).

![screenshot](docs/screenshot.png)

## Run it

~~~bash
npm install
npm run dev                               # open the printed URL and watch a match
npm test                                  # vitest tests for the sim core
npm run build                             # type-check + production build
npm run sim -- --matches 100 --seed 1     # headless batch, prints averages
~~~

Everything runs offline after `npm install`. There are no image, model or font assets: the
pitch, stands, players and ball are all generated in code.

URL options: `?home=lag&away=ner` (teams: lag, ner, aku, hta), `?seed=42`, `?half=10` (minutes
per half), `?speed=8`, `?f1=4-3-3&f2=4-4-2` (formations), `?start=30` (fast-forward to a minute).

Sim options: `--matches N --seed S --half MINUTES --home ID --away ID --fh 4-3-3 --fa 4-4-2 --json`.
Without `--home`/`--away` it rotates through every pairing. A full 90-minute match takes
about 1.5-2 s headless right now, so 100 matches is a few minutes (speeding this up is milestone M12).

## Controls

| Control | Action |
| --- | --- |
| Pause button / Space | Pause and resume |
| Speed | 1x to 32x playback |
| Formation pickers | Change either team's formation mid-match (4-4-2 or 4-3-3) |
| Restart | Replay the match from kick-off with the same seed |

The bottom bar shows the seed and the running replay hash.

## What the engine does now

- Fixed 1/20 s steps, seeded RNG (mulberry32) stored in the match state, ball physics in 4 sub-steps.
- Ball: gravity, air drag, bounces, rolling friction; ground and lofted passes solved to reach a target.
- Players hold a formation shape that shifts with the ball and with possession. The nearest
  defender presses, the next covers, defenders near goal pick up attackers, keepers come out.
- The ball carrier scores shooting, the best pass (with an interception-risk check) and
  dribbling, adds a little noise and picks one. Tackles and interceptions are rating against rating.
- Keepers dive within a reach set by their rating; saves are caught or parried.
- Goals are only ever scored by the ball crossing the line between the posts and under the bar.
- Kick-off, goals, throw-ins, goal kicks and corners (both simplified to a short pass), half time,
  ends swapping and full time.
- Formation changes are commands with a tick number, logged with the match, so a match is fully
  defined by (teams, seed, half length, commands) and replays to the same hash.

## Architecture

~~~
src/
  sim/          deterministic match engine: no Three.js, no DOM
    types.ts        match state, events, commands
    constants.ts    pitch and ball dimensions (metres), timing
    rng.ts          seeded RNG; noise without trig so it's identical on every JS engine
    math.ts         small vector helpers (only + - * / sqrt)
    physics.ts      ball flight, bounce and roll; pass solvers; ball prediction
    formations.ts   4-4-2 and 4-3-3 slot shapes
    ai.ts           team shape, pressing, marking, chasing loose balls, movement
    decide.ts       ball-carrier decisions: shoot, pass, dribble, clear
    possession.ts   gaining the ball and its bookkeeping
    rules.ts        lines, goals, restarts, kick-offs, halves, clock
    hash.ts         FNV-1a state hash and rolling replay hash
    sim.ts          createMatch / stepMatch / commands, tackles, loose-ball control
    headless.ts     simulateMatch() and batch summaries
  data/league.ts  fictional league, 4 clubs x 16 rated players
  render/         Three.js pitch, stands, goals, procedural players, camera, HTML HUD
  main.ts         fixed-timestep loop with interpolation; drives the sim and renders it
scripts/sim.ts  headless batch runner
tests/          vitest tests for physics, rules, rng, data and the sim
~~~

The rendering layer only reads `MatchState`; the sim never imports from `render/`. That split is
what makes headless batches, replays and later a season simulator possible.

## License

MIT, see [LICENSE](LICENSE). Three.js is MIT.
