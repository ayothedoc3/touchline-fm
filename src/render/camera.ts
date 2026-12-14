import * as THREE from 'three';
import { HALF_X } from '../sim/constants';

/** Side-on "broadcast" camera high in the main stand that follows the ball along the pitch. */
export class BroadcastCamera {
  readonly camera: THREE.PerspectiveCamera;
  private readonly look = new THREE.Vector3(0, 0, 0);
  private readonly pos = new THREE.Vector3(0, 34, 74);

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(30, aspect, 0.5, 600);
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }

  update(ballX: number, ballY: number, dt: number): void {
    const tx = Math.max(-HALF_X + 14, Math.min(HALF_X - 14, ballX));
    const k = 1 - Math.exp(-dt * 2.2);
    this.look.x += (tx - this.look.x) * k;
    this.look.z += (ballY * 0.35 - this.look.z) * k;
    this.pos.x += (tx * 0.85 - this.pos.x) * k;
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
