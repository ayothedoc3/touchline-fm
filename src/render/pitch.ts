import * as THREE from 'three';
import {
  CENTER_CIRCLE_RADIUS,
  GOAL_AREA_DEPTH,
  GOAL_AREA_HALF_WIDTH,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  HALF_X,
  HALF_Y,
  PENALTY_AREA_DEPTH,
  PENALTY_AREA_HALF_WIDTH,
  PENALTY_SPOT_DISTANCE,
} from '../sim/constants';

// Sim (x, y, z) maps to Three.js (x, z, y): x along the pitch, y up, z across.
const MARGIN = 4;
const PX = 12; // texture pixels per metre

function pitchTexture(): THREE.CanvasTexture {
  const w = (HALF_X + MARGIN) * 2 * PX;
  const h = (HALF_Y + MARGIN) * 2 * PX;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas not available');
  const X = (m: number) => (m + HALF_X + MARGIN) * PX;
  const Y = (m: number) => (m + HALF_Y + MARGIN) * PX;

  // Mown stripes.
  const stripes = 20;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f8f3a' : '#367f32';
    ctx.fillRect(Math.floor(i * sw), 0, Math.ceil(sw) + 1, h);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 0.12 * PX;
  ctx.strokeRect(X(-HALF_X), Y(-HALF_Y), HALF_X * 2 * PX, HALF_Y * 2 * PX);
  line(ctx, X(0), Y(-HALF_Y), X(0), Y(HALF_Y));
  circle(ctx, X(0), Y(0), CENTER_CIRCLE_RADIUS * PX, 0, Math.PI * 2);
  spot(ctx, X(0), Y(0));
  const arcHalf = Math.acos((PENALTY_AREA_DEPTH - PENALTY_SPOT_DISTANCE) / CENTER_CIRCLE_RADIUS);
  for (const side of [-1, 1]) {
    const gx = side * HALF_X;
    rect(ctx, X(gx), Y(-PENALTY_AREA_HALF_WIDTH), X(gx - side * PENALTY_AREA_DEPTH), Y(PENALTY_AREA_HALF_WIDTH));
    rect(ctx, X(gx), Y(-GOAL_AREA_HALF_WIDTH), X(gx - side * GOAL_AREA_DEPTH), Y(GOAL_AREA_HALF_WIDTH));
    const px = gx - side * PENALTY_SPOT_DISTANCE;
    spot(ctx, X(px), Y(0));
    const facing = side === 1 ? Math.PI : 0;
    circle(ctx, X(px), Y(0), CENTER_CIRCLE_RADIUS * PX, facing - arcHalf, facing + arcHalf);
    for (const ys of [-1, 1]) {
      const start = side === 1 ? (ys === 1 ? Math.PI : Math.PI / 2) : ys === 1 ? -Math.PI / 2 : 0;
      circle(ctx, X(gx), Y(ys * HALF_Y), PX, start, start + Math.PI / 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function rect(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a0: number, a1: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.stroke();
}

function spot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 0.2 * PX, 0, Math.PI * 2);
  ctx.fill();
}

function buildGoal(side: 1 | -1): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.4 });
  const r = 0.06;
  for (const z of [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(r, r, GOAL_HEIGHT, 12), white);
    post.position.set(side * HALF_X, GOAL_HEIGHT / 2, z);
    post.castShadow = true;
    g.add(post);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, GOAL_HALF_WIDTH * 2, 12), white);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(side * HALF_X, GOAL_HEIGHT, 0);
  bar.castShadow = true;
  g.add(bar);

  // Net as a grid of line segments: back, roof and two sides.
  const pts: number[] = [];
  const back = side * (HALF_X + GOAL_DEPTH);
  const front = side * HALF_X;
  const step = 0.3;
  for (let z = -GOAL_HALF_WIDTH; z <= GOAL_HALF_WIDTH + 1e-6; z += step) {
    pts.push(back, 0, z, back, GOAL_HEIGHT, z);
    pts.push(front, GOAL_HEIGHT, z, back, GOAL_HEIGHT, z);
  }
  for (let y = 0; y <= GOAL_HEIGHT + 1e-6; y += step) {
    pts.push(back, y, -GOAL_HALF_WIDTH, back, y, GOAL_HALF_WIDTH);
    for (const z of [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH]) pts.push(front, y, z, back, y, z);
  }
  for (let x = 0; x <= GOAL_DEPTH + 1e-6; x += step) {
    const px = side * (HALF_X + x);
    pts.push(px, GOAL_HEIGHT, -GOAL_HALF_WIDTH, px, GOAL_HEIGHT, GOAL_HALF_WIDTH);
    for (const z of [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH]) pts.push(px, 0, z, px, GOAL_HEIGHT, z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 })));
  return g;
}

/** Deterministic little LCG so the crowd looks the same every load. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function crowdTexture(seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas not available');
  const rnd = lcg(seed);
  ctx.fillStyle = '#1d222c';
  ctx.fillRect(0, 0, 512, 128);
  const palette = ['#d9d9d9', '#c0392b', '#1f6fd1', '#e8b923', '#2c3e50', '#8e44ad', '#f2f2f2', '#16a085'];
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = palette[Math.floor(rnd() * palette.length)];
    ctx.fillRect(Math.floor(rnd() * 512), Math.floor(rnd() * 128), 3, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function buildStand(length: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const tiers = 6;
  const tex = crowdTexture(seed);
  tex.repeat.set(length / 25, 1);
  const crowd = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#4a4f5a', roughness: 1 });
  for (let i = 0; i < tiers; i++) {
    const tier = new THREE.Mesh(new THREE.BoxGeometry(length, 1.2, 2.2), [concrete, concrete, crowd, concrete, crowd, concrete]);
    tier.position.set(0, 0.6 + i * 1.2, i * 2.2);
    g.add(tier);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(length + 2, 0.4, tiers * 2.2 + 3), concrete);
  roof.position.set(0, tiers * 1.2 + 4, (tiers * 2.2) / 2);
  g.add(roof);
  return g;
}

export function buildPitch(scene: THREE.Scene): void {
  scene.background = new THREE.Color('#0d1622');
  scene.fog = new THREE.Fog('#0d1622', 160, 320);

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(150, 110), new THREE.MeshStandardMaterial({ color: '#2f6e2b', roughness: 1 }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.01;
  apron.receiveShadow = true;
  scene.add(apron);

  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry((HALF_X + MARGIN) * 2, (HALF_Y + MARGIN) * 2),
    new THREE.MeshStandardMaterial({ map: pitchTexture(), roughness: 0.95 }),
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  scene.add(pitch);

  scene.add(buildGoal(1));
  scene.add(buildGoal(-1));

  const sideLen = HALF_X * 2 + 20;
  const endLen = HALF_Y * 2 + 10;
  const far = buildStand(sideLen, 1);
  far.position.set(0, 0, -(HALF_Y + 9));
  far.rotation.y = Math.PI;
  scene.add(far);
  const near = buildStand(sideLen, 2);
  near.position.set(0, 0, HALF_Y + 12);
  scene.add(near);
  for (const side of [-1, 1]) {
    const end = buildStand(endLen, 3 + side);
    end.position.set(side * (HALF_X + 10), 0, 0);
    end.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(end);
  }

  scene.add(new THREE.HemisphereLight('#dfe9ff', '#2d4a22', 1.1));
  const sun = new THREE.DirectionalLight('#ffffff', 1.6);
  sun.position.set(30, 70, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -70;
  sc.right = 70;
  sc.top = 50;
  sc.bottom = -50;
  sc.near = 10;
  sc.far = 200;
  scene.add(sun);
}
