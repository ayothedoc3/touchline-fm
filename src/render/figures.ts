import * as THREE from 'three';
import { BALL_RADIUS } from '../sim/constants';

// Procedural low-poly player. Legs and arms swing with speed. No skeleton or animation clips
// yet: kicking, tackling, diving and celebrations are roadmap items.

const SKIN = ['#8d5524', '#c68642', '#e0ac69', '#f1c27d', '#5c3a1e', '#ffdbac'];
/** Players are drawn a bit bigger than life so they read on a 105 m pitch. */
export const FIGURE_SCALE = 1.35;
/** The ball is drawn bigger than life too. */
export const BALL_DRAW_RADIUS = BALL_RADIUS * 2.2;

function limb(w: number, h: number, d: number, mat: THREE.Material, pivotY: number): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.y = pivotY;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.y = -h / 2;
  m.castShadow = true;
  pivot.add(m);
  return pivot;
}

export class PlayerFigure {
  readonly group = new THREE.Group();
  private readonly legL: THREE.Group;
  private readonly legR: THREE.Group;
  private readonly armL: THREE.Group;
  private readonly armR: THREE.Group;
  private phase = 0;

  constructor(shirt: string, shorts: string, skinIndex: number) {
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.7 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: shorts, roughness: 0.8 });
    const skinMat = new THREE.MeshStandardMaterial({ color: SKIN[skinIndex % SKIN.length], roughness: 0.8 });
    const sockMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.8 });

    this.legL = limb(0.15, 0.9, 0.17, sockMat, 0.92);
    this.legR = limb(0.15, 0.9, 0.17, sockMat, 0.92);
    this.legL.position.x = -0.11;
    this.legR.position.x = 0.11;
    this.armL = limb(0.1, 0.6, 0.11, shirtMat, 1.47);
    this.armR = limb(0.1, 0.6, 0.11, shirtMat, 1.47);
    this.armL.position.x = -0.3;
    this.armR.position.x = 0.3;

    const shortsMesh = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.27), shortsMat);
    shortsMesh.position.y = 0.88;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.58, 0.27), shirtMat);
    torso.position.y = 1.24;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skinMat);
    head.position.y = 1.68;
    for (const m of [shortsMesh, torso, head]) m.castShadow = true;

    this.group.add(this.legL, this.legR, this.armL, this.armR, shortsMesh, torso, head);
    this.group.scale.setScalar(FIGURE_SCALE);
  }

  /** x, y are sim coordinates; (fx, fy) the facing direction; speed in m/s. */
  update(x: number, y: number, fx: number, fy: number, speed: number, dt: number): void {
    this.group.position.set(x, 0, y);
    this.group.rotation.y = Math.atan2(fx, fy);
    this.phase += speed * dt * 2.4;
    const amp = Math.min(0.9, speed / 6);
    const swing = Math.sin(this.phase) * amp;
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.armL.rotation.x = -swing * 0.8;
    this.armR.rotation.x = swing * 0.8;
  }
}

export function makeBall(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#222222';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(10 + i * 22, i % 2 === 0 ? 18 : 46, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_DRAW_RADIUS, 20, 14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  ball.castShadow = true;
  return ball;
}
