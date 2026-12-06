import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  age: number;
  maxAge: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  gravity: number;
  color: THREE.Color;
}

export class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly slots: ParticleSlot[];
  private readonly capacity: number;
  private cursor = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;

  constructor(capacity = 240) {
    this.capacity = capacity;
    this.geometry = new THREE.OctahedronGeometry(0.24, 0);
    this.material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    this.slots = [];
    for (let i = 0; i < capacity; i++) {
      this.slots.push({
        active: false,
        age: 0,
        maxAge: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 0,
        gravity: 0,
        color: new THREE.Color(0xffffff),
      });
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.slots[i].color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public spawnBurst(
    origin: THREE.Vector3,
    count: number,
    colorHex: number | string,
    speed = 10,
    scale = 1.0,
    gravity = 9.0,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.slots[this.cursor];
      this.cursor = (this.cursor + 1) % this.capacity;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.45 + Math.random() * 0.45;
      slot.pos.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = speed * (0.4 + Math.random() * 0.8);
      slot.vel.set(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.abs(Math.cos(phi)) * spd * 0.75 + 2,
        Math.sin(phi) * Math.sin(theta) * spd,
      );
      slot.scale = scale * (0.65 + Math.random() * 0.7);
      slot.gravity = gravity;
      slot.color.set(colorHex);
      this.mesh.setColorAt(
        (this.cursor - 1 + this.capacity) % this.capacity,
        slot.color,
      );
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.capacity; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      anyChanged = true;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      s.vel.y -= s.gravity * dt;
      s.pos.addScaledVector(s.vel, dt);
      const t = 1 - s.age / s.maxAge;
      this.dummy.position.copy(s.pos);
      this.dummy.rotation.set(s.age * 5, s.age * 7, 0);
      this.dummy.scale.setScalar(s.scale * t);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (anyChanged) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
