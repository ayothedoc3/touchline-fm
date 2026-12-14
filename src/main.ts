import * as THREE from 'three';
import { TEAMS, findTeam } from './data/league';
import { BroadcastCamera } from './render/camera';
import { BALL_DRAW_RADIUS, PlayerFigure, makeBall } from './render/figures';
import { Hud, SPEEDS } from './render/hud';
import { buildPitch } from './render/pitch';
import { DT } from './sim/constants';
import { isFormationId } from './sim/formations';
import { matchMinute } from './sim/rules';
import { MatchSim } from './sim/sim';
import type { FormationId, MatchState } from './sim/types';

// URL options: ?home=lag&away=ner&seed=7&half=45&speed=4&f1=4-3-3&f2=4-4-2&start=30
const params = new URLSearchParams(location.search);
const home = findTeam(params.get('home')) ?? TEAMS[0];
const away = findTeam(params.get('away')) ?? (home === TEAMS[1] ? TEAMS[0] : TEAMS[1]);
const seed = Number(params.get('seed') ?? 7) || 7;
const halfLength = Math.max(1, Number(params.get('half') ?? 45)) * 60;
const startMinute = Number(params.get('start') ?? 0) || 0;
const f1 = params.get('f1');
const f2 = params.get('f2');
let formations: [FormationId, FormationId] = [isFormationId(f1) ? f1 : '4-4-2', isFormationId(f2) ? f2 : '4-3-3'];
const reqSpeed = Number(params.get('speed') ?? 4);
let speed = SPEEDS.includes(reqSpeed) ? reqSpeed : 4;
let paused = false;

function newSim(): MatchSim {
  const m = new MatchSim(home, away, { seed, halfLength, formations });
  // Fast-forward headlessly (handy for screenshots and debugging a moment in a match).
  while (startMinute > 0 && matchMinute(m.state) < startMinute && !m.finished) m.step();
  return m;
}

let sim = newSim();

const app = document.getElementById('app');
const hudRoot = document.getElementById('hud');
if (!app || !hudRoot) throw new Error('Missing #app or #hud');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
buildPitch(scene);

const figures = sim.state.players.map((p) => {
  const t = p.team === 0 ? home : away;
  const f = new PlayerFigure(p.slot === 0 ? t.colors.keeper : t.colors.shirt, t.colors.shorts, p.id * 7 + p.data.number);
  scene.add(f.group);
  return f;
});
const ball = makeBall();
scene.add(ball);
const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.7, 0.9, 32),
  new THREE.MeshBasicMaterial({ color: '#ffeb3b', transparent: true, opacity: 0.85 }),
);
ring.rotation.x = -Math.PI / 2;
ring.position.y = 0.03;
scene.add(ring);

const cam = new BroadcastCamera(window.innerWidth / window.innerHeight);
const hud = new Hud(hudRoot, sim.state, {
  onTogglePause: () => {
    paused = !paused;
  },
  onSpeed: (v) => {
    speed = v;
  },
  onFormation: (team, f) => {
    formations = team === 0 ? [f, formations[1]] : [formations[0], f];
    sim.queueCommand({ tick: sim.state.tick, team, type: 'formation', formation: f });
  },
  onRestart: () => {
    sim = newSim();
    hud.clearFeed();
    hud.setFormations(sim.state);
    snapshot(sim.state);
  },
});
hud.setSpeed(speed);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  cam.resize(window.innerWidth / window.innerHeight);
});
(window as unknown as { sim: () => MatchSim }).sim = () => sim;

// Previous-step positions so rendering can interpolate between fixed sim steps.
const prev = new Float64Array(22 * 2 + 3);
function snapshot(s: MatchState): void {
  s.players.forEach((p, i) => {
    prev[i * 2] = p.pos.x;
    prev[i * 2 + 1] = p.pos.y;
  });
  prev[44] = s.ball.pos.x;
  prev[45] = s.ball.pos.y;
  prev[46] = s.ball.pos.z;
}
snapshot(sim.state);

let last = performance.now();
let acc = 0;

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const s = sim.state;
  if (!paused && !sim.finished) {
    acc += dt * speed;
    let steps = 0;
    while (acc >= DT && steps < 400) {
      snapshot(s);
      hud.handle(sim.step(), now);
      acc -= DT;
      steps++;
    }
    if (steps === 400) acc = 0;
  }
  const alpha = paused || sim.finished ? 1 : Math.min(1, acc / DT);
  const lerp = (a: number, b: number) => a + (b - a) * alpha;
  s.players.forEach((p, i) => {
    const sp = Math.sqrt(p.vel.x * p.vel.x + p.vel.y * p.vel.y);
    figures[i].update(lerp(prev[i * 2], p.pos.x), lerp(prev[i * 2 + 1], p.pos.y), p.facing.x, p.facing.y, paused ? 0 : sp, dt * (paused ? 0 : Math.min(speed, 4)));
  });
  const bx = lerp(prev[44], s.ball.pos.x);
  const by = lerp(prev[45], s.ball.pos.y);
  ball.position.set(bx, lerp(prev[46], s.ball.pos.z) + BALL_DRAW_RADIUS, by);
  if (!paused) ball.rotation.z -= Math.sqrt(s.ball.vel.x ** 2 + s.ball.vel.y ** 2) * dt * speed * 2;
  const owner = s.ball.owner;
  ring.visible = owner !== null;
  if (owner !== null) ring.position.set(lerp(prev[owner * 2], s.players[owner].pos.x), 0.03, lerp(prev[owner * 2 + 1], s.players[owner].pos.y));
  cam.update(bx, by, dt);
  hud.update(s, paused, now);
  renderer.render(scene, cam.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
