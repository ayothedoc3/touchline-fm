# Roadmap

How Touchline FM gets from the current MVP to a complete football manager game. Each milestone
is roughly 3 or more hours of focused work. Every one has a goal, the part that's actually hard,
and checks that show it's done. Milestones within a stage can mostly be done in any order;
later stages assume the earlier ones.

Ground rules for every milestone:

- The match engine (`src/sim`) stays deterministic, with no Three.js or DOM imports. Same teams,
  seed, half length and commands give the same replay hash.
- `npm test` and `npm run build` pass. New rules or systems come with tests.
- Everything works offline, with no downloaded assets or datasets. Generate it or write it by hand.
- Clubs, players and the league stay fictional.

---

## Stage 0: MVP (done)

- Simple 3D pitch drawn on a canvas texture (stripes, all markings), goals with nets, stands with a generated crowd.
- 22 procedural player figures with a basic run cycle, ball, ball-carrier marker, broadcast camera that follows play.
- Watchable in the browser with pause, 1x-32x speed, live formation pickers for both teams and a restart button.
- Deterministic sim: fixed 1/20 s step, seeded RNG inside the state, ball physics in 4 sub-steps, FNV-1a state hash and rolling replay hash.
- Ball physics: gravity, air drag, bounce, rolling friction; ground and lofted pass solvers.
- Placeholder AI: shifting formation shape, one presser, one cover, goal-side marking near goal, loose-ball chasing, keeper positioning and rushing out.
- Ball carrier picks between shoot, pass (with an interception-risk check) and dribble; rating-based tackles, interceptions and keeper saves.
- Rules: goals from play only, kick-off, throw-in, goal kick, corner, half time with ends swapped, full time.
- Formations 4-4-2 and 4-3-3 as logged, replayable commands.
- Fictional 4-club league with 16 rated players each.
- Headless `simulateMatch` and `npm run sim` batch runner with averages.
- 32 unit tests.

Known MVP simplifications, each fixed by a milestone below:

- Numbers are uncalibrated. A 100-match batch (seed 1) currently gives about 4.2 goals a match,
  22 shots a team and 55% pass completion, against real top-flight figures of roughly
  2.7, 12-14 and 80-85%. Tackles and possession changes are far too frequent.
- No fouls, cards, offside, advantage or real set pieces. Throw-ins and corners are just a short pass.
- No headers or aerial duels: outfield players can't touch a ball above 1 m.
- The ball passes through posts and the crossbar, and the net doesn't stop it.
- No fatigue, injuries or substitutions; the bench exists only in the data.
- No stoppage time. The clock runs straight through each half.
- Players can stand in offside positions and nothing happens.
- Players are boxes with swinging limbs; no kick, tackle or dive animations.

---

## Stage 1: Match engine depth

### M1. Ball physics v2: woodwork, net, spin and first touch
**Goal:** Collisions with posts, crossbar and net; spin with a Magnus curve on shots and crosses; first-touch quality that depends on ball speed, height and the player's rating.
**Hard part:** Swept collision of a fast ball against thin cylinders at sub-step resolution without tunnelling, and keeping it deterministic. Spin has to be solvable, so a "curl it into the far corner" intent still lands where it was aimed.
**Done when:**
- Unit tests: ball hitting each post and the bar at several speeds rebounds with the expected angle; a ball into the net stops inside the goal.
- A shot struck with side spin curves and still crosses the goal line within 0.3 m of its aim point (test over 100 seeded shots).
- Woodwork hits appear in the event log; batch output reports hits per match.

### M2. Headers and aerial duels
**Goal:** Players jump for high balls; headers can be passes, clearances or shots; two players contest one ball.
**Hard part:** Predicting where a lofted ball can be met (time and height window) for every nearby player, then resolving a contest fairly and deterministically when two players arrive in the same tick.
**Done when:**
- Crosses into the box produce headed shots in a batch (non-zero headed goals per 100 matches).
- Tests: a ball at 1.8 m can be headed, one at 3 m can't; the duel winner depends on ratings and arrival time.
- Defenders head clearances away from goal (mean clearance direction points away from their own goal).

### M3. Off-ball movement and space
**Goal:** Attackers make runs in behind, show for the ball and spread out; midfielders support the carrier; defenders keep a line.
**Hard part:** A cheap pitch-control or space model (who reaches each cell first) that runs every few ticks for 22 players without wrecking performance, and turning it into movement that looks purposeful rather than jittery.
**Done when:**
- Average distance from the carrier to the nearest open teammate drops measurably versus the MVP (batch metric).
- Pass completion rises toward 75%+ without changing pass accuracy constants.
- A debug overlay in the browser shows the space model for one team.

### M4. Fouls, advantage and cards
**Goal:** Tackles can be fouls depending on timing, angle and the tackler's rating; the referee plays advantage, gives free kicks, yellow and red cards; sent-off players leave the pitch.
**Hard part:** A referee that decides from what happened on the pitch (contact geometry, ball played first or not, position of the foul), not from a random "foul chance"; and the advantage rule, which needs a short look-ahead before deciding.
**Done when:**
- Tests for clean tackle vs foul cases built from fixed positions; advantage played then called back when it doesn't pay off.
- A red card leaves the team with 10 and the formation reshapes.
- Batch: fouls and cards per match reported; second yellow becomes a red.

### M5. Offside
**Goal:** Offside judged at the moment of the pass, including the second-last defender rule, own half, and not interfering with play.
**Hard part:** Snapshotting positions at the exact pass sub-step and deciding "involvement" later, when the player actually plays the ball. Defences then need to hold a line, and attackers to time runs, or the rule just kills attacks.
**Done when:**
- Tests: level is onside, behind the ball is onside, in own half is onside, offside player not touching the ball is not penalised.
- Offsides per match reported in batches; the browser shows a flag event.
- Attackers time runs (offside count settles to a plausible 1-4 per team per match).

### M6. Real set pieces
**Goal:** Proper throw-ins (thrown, with range), corners with crosses and box positioning, direct and indirect free kicks with walls, penalties.
**Hard part:** Each restart needs its own positioning phase for both teams, a taker decision, and in-play hand-off, all deterministic. Penalties need a taker vs keeper model that respects both ratings.
**Done when:**
- Tests for every restart type: correct taker, legal positions (wall 9.15 m, players outside the box for penalties).
- Batch: corners, free kicks and penalties per match reported, with conversion rates.
- Watching in the browser, a corner shows players gathering in the box before the cross.

### M7. Goalkeeper model
**Goal:** Real keeper positioning (angles, narrowing), diving with reaction time and reach, catch vs parry vs tip-over, distribution choices, sweeping behind a high line.
**Hard part:** A dive model where save probability comes out of time-to-reach versus ball arrival, instead of a flat percentage, and making keeper ratings matter without making them decide games.
**Done when:**
- Tests: shots to the corner from 25 m are saved more often than from 8 m; a better keeper saves measurably more over 2,000 seeded shots.
- Save percentage in batches sits in a target band the developer sets (for example 65-75%).
- Keepers sometimes rush out and claim through balls.

### M8. Fatigue, injuries and substitutions
**Goal:** Stamina that drains with sprinting and recovers at stoppages, affecting pace and decisions; random-but-seeded injuries; five substitutions in three windows, by AI and by the user.
**Hard part:** Tuning drain so late-game effects are visible but not silly, and making substitutions a logged command so replays stay exact.
**Done when:**
- Distance covered and sprint counts per player are reported; tired players are measurably slower in the last 15 minutes.
- AI managers make substitutions; the user can make them from the browser; replay hashes still match.
- Tests for the substitution rules (max 5, max 3 windows, no re-entry).

---

## Stage 2: Tactics, calibration and replays

### M9. Team instructions
**Goal:** Pressing intensity, defensive line height, width, tempo and passing directness as sliders per team, changeable mid-match.
**Hard part:** Every instruction has to change behaviour in the expected direction without breaking anything else. That needs batch tests, not eyeballing.
**Done when:**
- For each instruction, a batch shows the expected direction: high press raises possession won in the final third, a high line gives up more balls in behind, direct passing cuts pass count.
- Instructions are commands with ticks; replays match.
- The browser shows the sliders for both teams.

### M10. More formations and player roles
**Goal:** 4-2-3-1, 3-5-2, 5-3-2 and 4-1-4-1; per-slot roles (full-back vs wing-back, target man vs false nine, box-to-box, holding midfielder); separate in- and out-of-possession shapes.
**Hard part:** Roles have to change movement and decisions, not just a label, and formations with back threes need different defensive logic.
**Done when:**
- Every formation passes a shape test (11 slots, a keeper, valid coordinates) and can be switched live.
- Batch heatmaps show a wing-back higher up the pitch than a full-back.
- Formation-vs-formation batch tables show measurable differences.

### M11. Calibration harness
**Goal:** A batch tool that runs 10,000 matches and checks goals, shots, shots on target, pass completion, possession spread, cards, corners, home advantage and the scoreline distribution against target ranges the developer sets.
**Hard part:** Making 10,000 matches fast enough (worker threads, chunked seeds, merging results) and tuning many interacting constants without overfitting one stat.
**Done when:**
- `npm run calibrate` prints each metric with its target range and pass/fail.
- All core metrics land inside their ranges (for example 2.5-3.0 goals a match).
- Scoreline frequencies are close to a Poisson model with the same mean (chi-square check in the report).
- A JSON report is written so later changes can be compared against it.

### M12. Performance
**Goal:** Headless speed for season simulation, and a stable frame rate in the browser.
**Hard part:** Profiling and fixing hot paths (allocations in AI loops, spatial queries, prediction steps) while keeping results bit-for-bit identical, which the replay hash makes checkable.
**Done when:**
- A full 90-minute match runs in under 150 ms headless (from about 1.8 s in the MVP), with the hash unchanged for the benchmark seeds.
- The browser holds 60 fps at 1x and 30+ fps at 32x on a mid-range laptop.
- A benchmark script prints ms per match and is part of the README.

### M13. Replay system
**Goal:** Save a match as (teams, seed, config, commands), reload it, and scrub through it with keyframes; rewind, jump to goals, watch at any speed.
**Hard part:** Seeking needs periodic full-state keyframes plus re-simulation from the nearest one, and it all has to land on the same hash as the original run. Cross-browser determinism needs checking too.
**Done when:**
- Saving and reloading a replay reproduces the final hash.
- Seeking to any minute is under 1 s; a timeline bar with goal markers works.
- A test replays stored replay files and checks their hashes (a regression suite for the engine).

---

## Stage 3: Presentation

### M14. Player animation upgrade
**Goal:** A simple procedural skeleton with poses for running, kicking, passing, tackling, diving, celebrating and throw-ins; shirt numbers and names on kits.
**Hard part:** Driving animation from sim events (a kick happens on a specific tick) and blending smoothly at any playback speed, without assets.
**Done when:**
- Every sim action type has a visible animation.
- Numbers are readable from the broadcast camera.
- No visual popping when changing speed or pausing.

### M15. Cameras and match presentation
**Goal:** Several cameras (broadcast, tactical top-down, behind the goal, player cam), automatic goal replays, a highlights mode that skips quiet passages.
**Hard part:** Good automatic camera direction (what to frame, when to cut) and highlights detection from events.
**Done when:**
- Switchable cameras from the HUD; a 2D tactical view that shows formation lines.
- After a goal, a short replay plays automatically from the replay system.
- Highlights mode shows a full match in under 5 minutes, with every goal included.

### M16. Commentary and match stats
**Goal:** Event-driven text commentary, a full stats screen (shots map, pass map, heatmaps, xG), player ratings at the end.
**Hard part:** Commentary that varies and stays accurate to what happened, and an xG model computed from the engine's own shot data rather than invented numbers.
**Done when:**
- A full match produces commentary with no repeated line within 5 minutes of play.
- The stats screen shows shot and pass maps from the event log.
- Player ratings correlate with contributions (goals, key passes, tackles) in a batch check.

### M17. Procedural audio
**Goal:** Crowd ambience that reacts to danger and goals, whistle, ball contact sounds, all generated with the Web Audio API.
**Hard part:** Making synthesized sound convincing and driving crowd intensity from game state.
**Done when:**
- Audio toggle in the HUD; no audio files in the repo.
- Crowd swells on attacks into the box and roars on goals.

---

## Stage 4: The manager game

### M18. Squads and player model
**Goal:** Fuller attributes (stamina, strength, heading, vision, composure, positioning), preferred positions, form and morale; a squad screen and team selection that feeds the match engine.
**Hard part:** Adding attributes in a way the engine actually uses, and keeping old saves and replays loadable.
**Done when:**
- Squad screen lists players with attributes; the user picks the XI and bench.
- Each new attribute has a test showing it changes an engine outcome.
- A fictional name and player generator creates new squads from a seed.

### M19. Season and league
**Goal:** A full season: fixture list (double round robin), league table with tiebreakers, other matches simulated headlessly, a calendar.
**Hard part:** Fixture generation with home/away balance, and simulating a whole round fast enough while the user waits.
**Done when:**
- A 20-team season generates valid fixtures (tests for balance and no clashes).
- The table updates after each round with correct points, goal difference and tiebreakers.
- A full season simulates in under a minute.

### M20. Save, load and versioning
**Goal:** IndexedDB saves with autosave, schema versions and migrations, export and import as a file.
**Hard part:** Crash safety (never a half-written save) and migrating old saves when the data model changes.
**Done when:**
- Save, reload and continue gives identical results to not saving (hash check).
- A test loads a saved file from an older schema and migrates it.
- Killing the tab mid-save never corrupts the previous save.

### M21. Transfers, contracts and finances
**Goal:** Player values, wages, contracts, budgets, AI clubs buying and selling, youth intake, aging and development.
**Hard part:** An economy that stays stable over many seasons without inflation or every good player ending up at one club.
**Done when:**
- A 20-season headless run keeps total league wages and values within set bounds.
- AI clubs fill weak positions; squad sizes stay legal.
- Players develop and decline by age in a believable curve (batch plot).

### M22. Match day and the full game loop
**Goal:** Main menu, new game, pre-match team selection, in-match tactical changes and substitutions, post-match report, back to the season. Keyboard accessible.
**Hard part:** Tying every system into one smooth loop and keeping the UI responsive while the sim runs.
**Done when:**
- A new player can start a game, play a full season and see the final table without touching the console.
- Every in-match decision is a logged command, so any played match can be replayed exactly.
- A headless smoke-test script plays through a whole season of the game loop.
