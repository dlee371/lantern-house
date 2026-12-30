import * as THREE from 'three';
import { CONFIG } from '../config.js';

// Follows the mouse and makes cards tilt toward it and lift when hovered.
export class CardPointer {
  constructor(stage) {
    this.stage = stage;
    this.at = new THREE.Vector2(9, 9); // off screen
    this.ray = new THREE.Raycaster();
    this.hovered = null;
    this.middle = new THREE.Vector3();
    stage.canvas.addEventListener('pointermove', (e) => this.move(e));
    stage.canvas.addEventListener('pointerleave', () => this.at.set(9, 9));
  }

  move(event) { this.stage.toPointer(event, this.at); }

  pick(objects) {
    this.ray.setFromCamera(this.at, this.stage.camera);
    const hit = this.ray.intersectObjects(objects, false)[0];
    return hit && { card: hit.object.userData.card, deck: hit.object.userData.deck, point: hit.point };
  }

  // Where the mouse points on a level plane at this height.
  onPlane(height, out) {
    this.ray.setFromCamera(this.at, this.stage.camera);
    const { origin, direction } = this.ray.ray;
    return out.copy(origin).addScaledVector(direction, (height - origin.y) / direction.y);
  }

  release() {
    const c = this.hovered; this.hovered = null;
    if (c) c.lift.target = c.tiltX.target = c.tiltZ.target = 0;
  }

  hover(hit) {
    const card = hit?.card ?? null;
    if (this.hovered !== card) this.release();
    this.hovered = card;
    if (!card) return;
    card.lift.frequency = 3.6;
    card.lift.target = CONFIG.cards.hoverLift;
    const middle = card.object.getWorldPosition(this.middle);
    card.tiltX.target = (hit.point.z - middle.z) * 0.42;
    card.tiltZ.target = -(hit.point.x - middle.x) * 0.55;
  }
}
