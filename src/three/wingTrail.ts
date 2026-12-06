import * as THREE from 'three';

const SAMPLES_PER_RIBBON = 16;
const VERTS_PER_RIBBON = SAMPLES_PER_RIBBON * 2;

interface RibbonSlot {
  points: THREE.Vector3[];
  smoothedHead: THREE.Vector3;
  color: THREE.Color;
  width: number;
  active: boolean;
}

const _tan = new THREE.Vector3();
const _side = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/**
 * Zero-GC pooled aerodynamic wingtip & ability energy ribbon system.
 */
export class WingTrailSystem {
  public readonly group = new THREE.Group();
  private readonly ribbons: Map<string, RibbonSlot[]> = new Map();
  private readonly meshMap: Map<string, THREE.Mesh[]> = new Map();
  private readonly material: THREE.MeshBasicMaterial;

  constructor() {
    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }

  public registerBird(birdKey: string, count = 2): void {
    if (this.ribbons.has(birdKey)) return;
    const slots: RibbonSlot[] = [];
    const meshes: THREE.Mesh[] = [];

    for (let r = 0; r < count; r++) {
      const points: THREE.Vector3[] = [];
      for (let i = 0; i < SAMPLES_PER_RIBBON; i++) {
        points.push(new THREE.Vector3());
      }
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(VERTS_PER_RIBBON * 3);
      const colors = new Float32Array(VERTS_PER_RIBBON * 3);
      const indices: number[] = [];
      for (let i = 0; i < SAMPLES_PER_RIBBON - 1; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
      geo.setIndex(indices);
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mesh = new THREE.Mesh(geo, this.material);
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.group.add(mesh);

      slots.push({
        points,
        smoothedHead: new THREE.Vector3(),
        color: new THREE.Color('#ffffff'),
        width: 0.12,
        active: false,
      });
      meshes.push(mesh);
    }

    this.ribbons.set(birdKey, slots);
    this.meshMap.set(birdKey, meshes);
  }

  public updateBirdTrails(
    birdKey: string,
    emitters: THREE.Vector3[],
    visible: boolean,
    colorHex: string,
    width: number,
    _upAxis?: THREE.Vector3,
  ): void {
    const slots = this.ribbons.get(birdKey);
    const meshes = this.meshMap.get(birdKey);
    if (!slots || !meshes) return;

    for (let r = 0; r < slots.length; r++) {
      const slot = slots[r];
      const mesh = meshes[r];
      const tip = emitters[r];
      if (!visible || !tip) {
        if (slot.active) {
          slot.active = false;
          mesh.visible = false;
        }
        continue;
      }

      if (!slot.active) {
        slot.active = true;
        slot.smoothedHead.copy(tip);
        for (let i = 0; i < SAMPLES_PER_RIBBON; i++) {
          slot.points[i].copy(tip);
        }
      } else {
        // Track XZ tightly while gently smoothing vertical wing-flap jitter
        slot.smoothedHead.x = tip.x;
        slot.smoothedHead.z = tip.z;
        slot.smoothedHead.y = THREE.MathUtils.lerp(slot.smoothedHead.y, tip.y, 0.35);

        for (let i = SAMPLES_PER_RIBBON - 1; i > 0; i--) {
          slot.points[i].copy(slot.points[i - 1]);
        }
        slot.points[0].copy(slot.smoothedHead);
      }

      slot.color.set(colorHex);
      slot.width = width;
      mesh.visible = true;

      const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const colAttr = mesh.geometry.attributes.color as THREE.BufferAttribute;

      for (let i = 0; i < SAMPLES_PER_RIBBON; i++) {
        const p = slot.points[i];
        const nextP =
          i < SAMPLES_PER_RIBBON - 1 ? slot.points[i + 1] : slot.points[i - 1];
        if (i < SAMPLES_PER_RIBBON - 1) {
          _tan.subVectors(p, nextP);
        } else {
          _tan.subVectors(nextP, p);
        }
        if (_tan.lengthSq() < 0.0001) {
          _side.set(1, 0, 0);
        } else {
          _tan.normalize();
          _side.crossVectors(_tan, _up);
          if (_side.lengthSq() < 0.0001) _side.set(1, 0, 0);
          else _side.normalize();
        }

        const t = 1 - i / (SAMPLES_PER_RIBBON - 1);
        const w = slot.width * Math.pow(t, 0.75);
        const vIdx = i * 2;

        posAttr.setXYZ(
          vIdx,
          p.x + _side.x * w,
          p.y + _side.y * w,
          p.z + _side.z * w,
        );
        posAttr.setXYZ(
          vIdx + 1,
          p.x - _side.x * w,
          p.y - _side.y * w,
          p.z - _side.z * w,
        );

        const intensity = t * t * 0.88;
        colAttr.setXYZ(
          vIdx,
          slot.color.r * intensity,
          slot.color.g * intensity,
          slot.color.b * intensity,
        );
        colAttr.setXYZ(
          vIdx + 1,
          slot.color.r * intensity,
          slot.color.g * intensity,
          slot.color.b * intensity,
        );
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }
  }

  public clearAll(): void {
    for (const meshes of this.meshMap.values()) {
      for (const m of meshes) {
        this.group.remove(m);
        m.geometry.dispose();
      }
    }
    this.ribbons.clear();
    this.meshMap.clear();
  }

  public dispose(): void {
    this.clearAll();
    this.material.dispose();
  }
}
