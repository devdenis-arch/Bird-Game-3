import * as THREE from 'three';
import { BIRD_BY_ID } from '../data/birds';
import { BirdId, Team } from '../types/game';

export interface BirdRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  leftOuterWing: THREE.Group;
  rightOuterWing: THREE.Group;
  leftWingTip: THREE.Object3D;
  rightWingTip: THREE.Object3D;
  tailPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  carriedEgg: THREE.Mesh;
  teamRing: THREE.Mesh;
  auraMesh: THREE.Mesh;
  auraRing: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissives: THREE.Color[];
  dispose: () => void;
}

export interface BirdAppearanceOptions {
  birdId: BirdId;
  team?: Team;
  skinId?: string | null;
  hatId?: string | null;
  glassesId?: string | null;
  accessoryId?: string | null;
}

let cachedFeatherBump: THREE.CanvasTexture | null = null;

function getFeatherBumpTexture(): THREE.CanvasTexture {
  if (cachedFeatherBump) return cachedFeatherBump;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Overlapping scalloped feather plumage pattern for PBR bump relief
  const rows = 10;
  const cols = 8;
  const cellW = 256 / cols;
  const cellH = 256 / rows;
  for (let r = 0; r <= rows + 1; r++) {
    const offsetX = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols + 1; c++) {
      const cx = c * cellW + offsetX;
      const cy = r * cellH;
      const grad = ctx.createRadialGradient(cx, cy - cellH * 0.15, 2, cx, cy, cellW * 0.65);
      grad.addColorStop(0, '#d8d8d8');
      grad.addColorStop(0.65, '#8a8a8a');
      grad.addColorStop(1, '#363636');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cellW * 0.56, cellH * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();

      // Central rachis barb line
      ctx.strokeStyle = 'rgba(235, 235, 235, 0.4)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - cellH * 0.5);
      ctx.lineTo(cx, cy + cellH * 0.5);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedFeatherBump = tex;
  return tex;
}

function getSkinColors(birdId: BirdId, skinId?: string | null) {
  const def = BIRD_BY_ID[birdId] ?? BIRD_BY_ID.eagle;
  if (skinId === 'skin_gold') {
    return {
      primary: '#f59e0b',
      secondary: '#fef08a',
      accent: '#b45309',
      beak: '#fde047',
      metalness: 0.72,
      roughness: 0.22,
    };
  }
  if (skinId === 'skin_crimson') {
    return {
      primary: '#dc2626',
      secondary: '#fb923c',
      accent: '#fef08a',
      beak: '#f97316',
      metalness: 0.28,
      roughness: 0.38,
    };
  }
  if (skinId === 'skin_cyber') {
    return {
      primary: '#0891b2',
      secondary: '#1e293b',
      accent: '#22d3ee',
      beak: '#38bdf8',
      metalness: 0.52,
      roughness: 0.26,
    };
  }
  const iridescent = birdId === 'hummingbird' || birdId === 'crow' || birdId === 'pigeon';
  return {
    primary: def.primaryColor,
    secondary: def.secondaryColor,
    accent: def.accentColor,
    beak: def.beakColor,
    metalness: iridescent ? 0.34 : 0.1,
    roughness: iridescent ? 0.35 : 0.54,
  };
}

function createSculptedFeatherGeometry(length: number, width: number, thickness: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -width * 0.35);
  shape.quadraticCurveTo(length * 0.55, -width * 0.55, length, -width * 0.12);
  shape.quadraticCurveTo(length * 1.04, 0, length, width * 0.14);
  shape.quadraticCurveTo(length * 0.55, width * 0.52, 0, width * 0.35);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: thickness * 0.35,
    bevelSegments: 1,
    curveSegments: 4,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, thickness * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

export function createBirdRig(options: BirdAppearanceOptions): BirdRig {
  const def = BIRD_BY_ID[options.birdId] ?? BIRD_BY_ID.eagle;
  const colors = getSkinColors(options.birdId, options.skinId);
  const featherBump = getFeatherBumpTexture();

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];
  const baseEmissives: THREE.Color[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T, flashable = false): T => {
    materials.push(m);
    if (flashable && m instanceof THREE.MeshStandardMaterial) {
      flashMaterials.push(m);
      baseEmissives.push(m.emissive.clone());
    }
    return m;
  };

  const primaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: colors.primary,
      roughness: colors.roughness,
      metalness: colors.metalness,
      bumpMap: featherBump,
      bumpScale: 0.03,
    }),
    true,
  );
  const secondaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: colors.secondary,
      roughness: Math.min(0.9, colors.roughness + 0.12),
      metalness: colors.metalness * 0.55,
      bumpMap: featherBump,
      bumpScale: 0.025,
    }),
    true,
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: colors.accent,
      roughness: 0.36,
      metalness: 0.22,
      bumpMap: featherBump,
      bumpScale: 0.022,
    }),
    true,
  );
  const beakMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: colors.beak,
      roughness: 0.24,
      metalness: 0.18,
    }),
  );
  const eyeRingMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 }),
  );
  const irisColor =
    def.id === 'eagle' || def.id === 'owl' || def.id === 'shoebill'
      ? '#fbbf24'
      : def.id === 'cardinal'
        ? '#dc2626'
        : def.id === 'penguin'
          ? '#38bdf8'
          : '#f8fafc';
  const irisMat = trackMat(
    new THREE.MeshStandardMaterial({ color: irisColor, roughness: 0.2, metalness: 0.1 }),
  );
  const pupilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#050507', roughness: 0.06, metalness: 0.45 }),
  );
  const catchlightMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  );

  // Bird-specific anatomical proportions
  const isOstrich = def.id === 'ostrich';
  const isPenguin = def.id === 'penguin';
  const isHummingbird = def.id === 'hummingbird';
  const isShoebill = def.id === 'shoebill';
  const isOwl = def.id === 'owl';
  const isEagle = def.id === 'eagle';
  const isCardinal = def.id === 'cardinal';
  const isParrot = def.id === 'parrot';
  const isSeagull = def.id === 'seagull';
  const isCrow = def.id === 'crow';

  // 1. Sculpted Aerodynamic Fuselage (LatheGeometry rotated along Z)
  const lathePts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.78),
    new THREE.Vector2(0.16, -0.66),
    new THREE.Vector2(0.32, -0.44),
    new THREE.Vector2(0.45, -0.15),
    new THREE.Vector2(0.48, 0.16),
    new THREE.Vector2(0.41, 0.44),
    new THREE.Vector2(0.24, 0.65),
    new THREE.Vector2(0.02, 0.72),
  ];
  const torsoGeo = trackGeo(new THREE.LatheGeometry(lathePts, 18));
  torsoGeo.rotateX(Math.PI / 2);
  torsoGeo.scale(
    isPenguin ? 0.94 : isOstrich ? 1.05 : 0.9,
    isPenguin ? 1.18 : 0.82,
    isOstrich ? 1.1 : 1.06,
  );
  const torso = new THREE.Mesh(torsoGeo, primaryMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Layered Breast Plumage & Back Mantle Saddle
  const bellyGeo = trackGeo(new THREE.SphereGeometry(0.4, 16, 12));
  bellyGeo.scale(0.76, 0.68, 1.24);
  const belly = new THREE.Mesh(bellyGeo, secondaryMat);
  belly.position.set(0, -0.09, 0.07);
  belly.castShadow = true;
  bodyPivot.add(belly);

  const mantleGeo = trackGeo(new THREE.SphereGeometry(0.38, 14, 10));
  mantleGeo.scale(0.84, 0.45, 1.18);
  const mantle = new THREE.Mesh(mantleGeo, isEagle || isSeagull ? primaryMat : accentMat);
  mantle.position.set(0, 0.22, -0.05);
  mantle.castShadow = true;
  bodyPivot.add(mantle);

  // Neck Collar Ring for Eagle / Pigeon / Parrot
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.22, 0.07, 8, 16));
  const collar = new THREE.Mesh(
    collarGeo,
    isEagle || isPigeonIridescent(def.id) ? secondaryMat : accentMat,
  );
  collar.rotation.x = Math.PI * 0.42;
  collar.position.set(0, 0.19, 0.49);
  bodyPivot.add(collar);

  function isPigeonIridescent(id: BirdId): boolean {
    return id === 'pigeon' || id === 'parrot';
  }

  // 2. Sculpted Neck & Expressive Head Group
  const headGroup = new THREE.Group();
  const neckHeight = isOstrich ? 0.98 : isShoebill ? 0.44 : isPenguin ? 0.36 : 0.24;
  const neckZ = isOstrich ? 0.46 : 0.52;

  if (isOstrich || isShoebill) {
    const neckGeo = trackGeo(
      new THREE.CylinderGeometry(isOstrich ? 0.1 : 0.15, isOstrich ? 0.17 : 0.22, neckHeight, 12),
    );
    const neck = new THREE.Mesh(neckGeo, isOstrich ? accentMat : primaryMat);
    neck.position.set(0, neckHeight * 0.44 + 0.12, neckZ - 0.06);
    neck.rotation.x = 0.26;
    neck.castShadow = true;
    bodyPivot.add(neck);
  }

  headGroup.position.set(
    0,
    isOstrich ? 1.02 : isShoebill ? 0.5 : isPenguin ? 0.46 : 0.29,
    isOstrich ? 0.62 : 0.58,
  );
  bodyPivot.add(headGroup);

  const headSize = isOwl ? 0.35 : isShoebill ? 0.33 : isHummingbird ? 0.22 : 0.28;
  const headGeo = trackGeo(new THREE.SphereGeometry(headSize, 16, 14));
  headGeo.scale(isOwl ? 1.18 : 0.96, isOwl ? 1.04 : 0.95, 1.08);
  const headMesh = new THREE.Mesh(
    headGeo,
    isEagle || isSeagull ? secondaryMat : primaryMat,
  );
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Owl Facial Disc & Raptor Fierce Brow Ridges
  if (isOwl) {
    const discGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 16));
    discGeo.rotateX(Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, secondaryMat);
    disc.position.set(0, -0.01, headSize * 0.72);
    headGroup.add(disc);
  } else if (isEagle || isShoebill || isCrow || isCardinal) {
    const browGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.045, 0.16));
    [-1, 1].forEach((side) => {
      const brow = new THREE.Mesh(browGeo, isEagle ? secondaryMat : accentMat);
      brow.position.set(side * headSize * 0.55, 0.11, headSize * 0.55);
      brow.rotation.z = side * -0.28;
      brow.rotation.y = side * 0.22;
      headGroup.add(brow);
    });
  }

  // Crest / Plume / Ear Tufts
  if (isCardinal || isParrot || isShoebill || isOwl) {
    if (isOwl) {
      const tuftGeo = trackGeo(new THREE.ConeGeometry(0.07, 0.25, 6));
      [-1, 1].forEach((side) => {
        const tuft = new THREE.Mesh(tuftGeo, accentMat);
        tuft.position.set(side * 0.2, headSize * 0.85, 0.04);
        tuft.rotation.z = -side * 0.45;
        headGroup.add(tuft);
      });
    } else {
      for (let c = 0; c < 3; c++) {
        const crestGeo = trackGeo(new THREE.ConeGeometry(0.075 - c * 0.015, 0.3 - c * 0.05, 7));
        const crest = new THREE.Mesh(crestGeo, isCardinal ? primaryMat : accentMat);
        crest.position.set(0, headSize * (0.95 - c * 0.08), -0.04 - c * 0.08);
        crest.rotation.x = -0.58 - c * 0.18;
        headGroup.add(crest);
      }
    }
  }

  // Multi-Layer Expressive Eyes (Orbital Ring + Colored Iris + Glossy Pupil + Catchlight)
  const eyeScale = isOwl ? 1.48 : isShoebill ? 1.22 : 1.0;
  const ringGeo = trackGeo(new THREE.SphereGeometry(0.076 * eyeScale, 10, 8));
  const irisGeo = trackGeo(new THREE.SphereGeometry(0.062 * eyeScale, 10, 8));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.038 * eyeScale, 8, 8));
  const catchGeo = trackGeo(new THREE.SphereGeometry(0.015 * eyeScale, 6, 6));
  const eyeX = isOwl ? 0.14 : headSize * 0.68;
  const eyeZ = isOwl ? headSize * 0.8 : headSize * 0.56;

  [-1, 1].forEach((side) => {
    const ring = new THREE.Mesh(ringGeo, eyeRingMat);
    ring.position.set(side * eyeX, 0.045, eyeZ);
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(side * (eyeX + side * 0.01), 0.045, eyeZ + 0.016 * eyeScale);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(side * (eyeX + (isOwl ? 0 : side * 0.028)), 0.045, eyeZ + 0.042 * eyeScale);
    const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
    catchlight.position.set(
      side * (eyeX + (isOwl ? 0.02 : side * 0.036)),
      0.068,
      eyeZ + 0.065 * eyeScale,
    );
    headGroup.add(ring, iris, pupil, catchlight);
  });

  // Detailed 2-Part Beak
  if (isShoebill) {
    const upperGeo = trackGeo(new THREE.BoxGeometry(0.25, 0.15, 0.5));
    const upper = new THREE.Mesh(upperGeo, beakMat);
    upper.position.set(0, -0.01, headSize + 0.19);
    upper.rotation.x = 0.08;
    const lowerGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.07, 0.42));
    const lower = new THREE.Mesh(lowerGeo, accentMat);
    lower.position.set(0, -0.08, headSize + 0.15);
    const hookGeo = trackGeo(new THREE.ConeGeometry(0.075, 0.15, 6));
    const hook = new THREE.Mesh(hookGeo, beakMat);
    hook.position.set(0, -0.08, headSize + 0.43);
    hook.rotation.x = Math.PI * 0.9;
    headGroup.add(upper, lower, hook);
  } else if (isHummingbird) {
    const needleGeo = trackGeo(new THREE.ConeGeometry(0.034, 0.62, 8));
    needleGeo.rotateX(Math.PI / 2);
    const needle = new THREE.Mesh(needleGeo, beakMat);
    needle.position.set(0, -0.02, headSize + 0.27);
    headGroup.add(needle);
  } else if (isEagle || isOwl || isParrot) {
    const upperGeo = trackGeo(new THREE.ConeGeometry(0.105, 0.3, 8));
    upperGeo.rotateX(Math.PI * 0.56);
    const upper = new THREE.Mesh(upperGeo, beakMat);
    upper.position.set(0, -0.03, headSize + 0.11);
    const hookGeo = trackGeo(new THREE.ConeGeometry(0.044, 0.13, 6));
    const hook = new THREE.Mesh(hookGeo, beakMat);
    hook.position.set(0, -0.08, headSize + 0.23);
    hook.rotation.x = Math.PI * 1.12;
    const lowerGeo = trackGeo(new THREE.ConeGeometry(0.07, 0.2, 6));
    lowerGeo.rotateX(Math.PI * 0.48);
    const lower = new THREE.Mesh(lowerGeo, beakMat);
    lower.position.set(0, -0.08, headSize + 0.06);
    headGroup.add(upper, hook, lower);
  } else {
    const upperGeo = trackGeo(new THREE.ConeGeometry(0.085, 0.32, 8));
    upperGeo.rotateX(Math.PI * 0.52);
    const upper = new THREE.Mesh(upperGeo, beakMat);
    upper.position.set(0, -0.02, headSize + 0.13);
    const lowerGeo = trackGeo(new THREE.ConeGeometry(0.06, 0.24, 6));
    lowerGeo.rotateX(Math.PI * 0.48);
    const lower = new THREE.Mesh(lowerGeo, beakMat);
    lower.position.set(0, -0.065, headSize + 0.09);
    headGroup.add(upper, lower);
    if (isSeagull) {
      const spot = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.028, 6, 6)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.3 })),
      );
      spot.position.set(0, -0.055, headSize + 0.22);
      headGroup.add(spot);
    }
  }

  // 3. Sculpted Articulated Wings (Patagium + Secondary Coverts + 5 Fanned Primaries)
  const wingSpanScale =
    isOstrich || isPenguin ? 0.65 : isHummingbird ? 0.96 : isEagle ? 1.48 : isSeagull ? 1.32 : 1.15;
  const leftWingPivot = new THREE.Group();
  const rightWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.34, 0.11, 0.1);
  rightWingPivot.position.set(0.34, 0.11, 0.1);
  bodyPivot.add(leftWingPivot, rightWingPivot);

  const secondaryFeatherGeo = trackGeo(
    createSculptedFeatherGeometry(0.62 * wingSpanScale, 0.24, 0.045),
  );
  const primaryFeatherGeo = trackGeo(
    createSculptedFeatherGeometry(0.62 * wingSpanScale, 0.17, 0.036),
  );

  const buildWingSide = (
    pivot: THREE.Group,
    outerGroup: THREE.Group,
    sign: -1 | 1,
  ): THREE.Object3D => {
    // Sculpted airfoil inner wing arm
    const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.22, 10, 8));
    shoulderGeo.scale(1.65 * wingSpanScale, 0.26, 0.95);
    const shoulder = new THREE.Mesh(shoulderGeo, primaryMat);
    shoulder.position.set(sign * 0.32 * wingSpanScale, 0, -0.04);
    shoulder.castShadow = true;
    pivot.add(shoulder);

    // 4 overlapping secondary flight feathers swept backward (-Z)
    for (let s = 0; s < 4; s++) {
      const sec = new THREE.Mesh(secondaryFeatherGeo, s % 2 === 0 ? primaryMat : secondaryMat);
      sec.position.set(sign * (0.14 + s * 0.14) * wingSpanScale, -0.01, -0.02);
      sec.rotation.y = sign === 1 ? Math.PI * 0.42 : Math.PI * 0.58;
      sec.rotation.z = sign * -0.04;
      sec.castShadow = true;
      pivot.add(sec);
    }

    // Outer wrist joint + wing hand
    outerGroup.position.set(sign * 0.68 * wingSpanScale, 0.01, 0.02);
    pivot.add(outerGroup);

    const wristGeo = trackGeo(new THREE.SphereGeometry(0.16, 10, 8));
    wristGeo.scale(1.85 * wingSpanScale, 0.22, 0.85);
    const wrist = new THREE.Mesh(wristGeo, secondaryMat);
    wrist.position.set(sign * 0.24 * wingSpanScale, 0, -0.04);
    wrist.castShadow = true;
    outerGroup.add(wrist);

    // 5 fanned primary wingtip feathers swept backward (-Z)
    for (let f = 0; f < 5; f++) {
      const feather = new THREE.Mesh(
        primaryFeatherGeo,
        f >= 3 ? accentMat : f === 2 ? primaryMat : secondaryMat,
      );
      feather.position.set(
        sign * (0.14 + f * 0.08) * wingSpanScale,
        -0.005 * f,
        0.04 - f * 0.075,
      );
      // Fan progressively backward from leading edge (+X/-X) to trailing edge (-Z)
      const sweepAngle = 0.16 + f * 0.21;
      feather.rotation.y = sign === 1 ? sweepAngle : Math.PI - sweepAngle;
      feather.castShadow = true;
      outerGroup.add(feather);
    }

    // Exact wingtip anchor for glowing flight contrails
    const tipAnchor = new THREE.Object3D();
    tipAnchor.position.set(sign * 0.82 * wingSpanScale, 0, -0.14);
    outerGroup.add(tipAnchor);
    return tipAnchor;
  };

  const leftOuterWing = new THREE.Group();
  const rightOuterWing = new THREE.Group();
  const leftWingTip = buildWingSide(leftWingPivot, leftOuterWing, -1);
  const rightWingTip = buildWingSide(rightWingPivot, rightOuterWing, 1);

  // 4. Sculpted 5-Feather Fanned Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.03, -0.62);
  bodyPivot.add(tailPivot);
  const tailFeatherGeo = trackGeo(createSculptedFeatherGeometry(0.68, 0.18, 0.035));
  for (let i = -2; i <= 2; i++) {
    const tf = new THREE.Mesh(
      tailFeatherGeo,
      i === 0 ? primaryMat : Math.abs(i) === 1 ? secondaryMat : accentMat,
    );
    tf.position.set(i * 0.07, Math.abs(i) * -0.008, -0.02);
    // Point backward (-Z) and fan out cleanly
    tf.rotation.y = Math.PI * 0.5 + i * 0.17;
    tf.castShadow = true;
    tailPivot.add(tf);
  }

  // 5. Articulated Thighs, Tarsus & 3-Toed Talons
  const leftLegPivot = new THREE.Group();
  const rightLegPivot = new THREE.Group();
  const legLen = isOstrich ? 0.92 : isShoebill ? 0.58 : 0.3;
  leftLegPivot.position.set(-0.17, -0.26, 0.02);
  rightLegPivot.position.set(0.17, -0.26, 0.02);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  const thighGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.24, 8));
  thighGeo.rotateX(Math.PI);
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.025, legLen, 8));
  const toeGeo = trackGeo(new THREE.ConeGeometry(0.025, 0.18, 5));
  toeGeo.rotateX(Math.PI * 0.5);

  [leftLegPivot, rightLegPivot].forEach((lp) => {
    const thigh = new THREE.Mesh(thighGeo, primaryMat);
    thigh.position.set(0, -0.06, 0);
    const leg = new THREE.Mesh(legGeo, beakMat);
    leg.position.set(0, -legLen * 0.5, 0);
    lp.add(thigh, leg);
    [-0.32, 0, 0.32].forEach((angle) => {
      const toe = new THREE.Mesh(toeGeo, beakMat);
      toe.position.set(Math.sin(angle) * 0.06, -legLen, 0.06);
      toe.rotation.y = angle;
      lp.add(toe);
    });
  });

  // 6. Cosmetics: Hat, Glasses, Accessory
  if (options.hatId === 'hat_crown') {
    const crownMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.18 }),
    );
    const base = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.16, 0.11, 12)),
      crownMat,
    );
    base.position.set(0, headSize + 0.04, 0);
    headGroup.add(base);
    const spikeGeo = trackGeo(new THREE.ConeGeometry(0.04, 0.12, 6));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, crownMat);
      spike.position.set(Math.cos(a) * 0.13, headSize + 0.13, Math.sin(a) * 0.13);
      headGroup.add(spike);
    }
  } else if (options.hatId === 'hat_cap') {
    const capMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.5 }));
    const dome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(headSize * 0.88, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      capMat,
    );
    dome.position.set(0, headSize * 0.24, 0);
    const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.03, 0.22)), capMat);
    visor.position.set(0, headSize * 0.28, headSize * 0.88);
    headGroup.add(dome, visor);
  } else if (options.hatId === 'hat_viking') {
    const metalMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.78, roughness: 0.25 }),
    );
    const hornMat = trackMat(new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.35 }));
    const helm = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(headSize * 0.92, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      metalMat,
    );
    helm.position.set(0, headSize * 0.2, 0);
    const hornGeo = trackGeo(new THREE.ConeGeometry(0.05, 0.24, 7));
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(hornGeo, hornMat);
      horn.position.set(side * (headSize * 0.82), headSize * 0.55, 0);
      horn.rotation.z = -side * 0.75;
      headGroup.add(horn);
    });
    headGroup.add(helm);
  }

  if (options.glassesId === 'glasses_aviator' || options.glassesId === 'glasses_pixel') {
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#09090b', metalness: 0.9, roughness: 0.1 }),
    );
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.1, 0.08)), glassMat);
    frame.position.set(0, 0.045, headSize * 0.88);
    headGroup.add(frame);
  }

  if (options.accessoryId === 'acc_scarf') {
    const scarfMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.65 }));
    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.24, 0.055, 8, 16)), scarfMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.18, 0.45);
    const tail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.04, 0.5)), scarfMat);
    tail.position.set(0.14, 0.2, 0.06);
    tail.rotation.y = 0.25;
    bodyPivot.add(ring, tail);
  } else if (options.accessoryId === 'acc_halo') {
    const haloMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#facc15',
        emissiveIntensity: 0.9,
        roughness: 0.18,
      }),
    );
    const halo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.24, 0.032, 8, 20)), haloMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, headSize + 0.26, 0);
    headGroup.add(halo);
  }

  // 7. Carried Glowing Egg Mesh
  const eggGeo = trackGeo(new THREE.SphereGeometry(0.34, 16, 12));
  eggGeo.scale(0.84, 1.2, 0.84);
  const eggMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.18,
      metalness: 0.2,
    }),
  );
  const carriedEgg = new THREE.Mesh(eggGeo, eggMat);
  carriedEgg.position.set(0, -0.58, 0.14);
  carriedEgg.visible = false;
  bodyPivot.add(carriedEgg);

  // 8. Team Indicator Ring
  const teamColor =
    options.team === 'blue' ? '#38bdf8' : options.team === 'red' ? '#f43f5e' : '#eab308';
  const ringMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: teamColor,
      transparent: true,
      opacity: options.team ? 0.55 : 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const teamRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.68, 0.82, 24)), ringMat);
  teamRing.rotation.x = -Math.PI / 2;
  teamRing.position.set(0, -0.5, 0);
  teamRing.visible = Boolean(options.team);
  root.add(teamRing);

  // 9. Cinematic Energy Aura Shell + Spinning Orbit Ring (no wireframe)
  const auraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#22c55e',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const auraMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.95, 16, 12)), auraMat);
  auraMesh.visible = false;
  bodyPivot.add(auraMesh);

  const auraRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#4ade80',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const auraRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.18, 0.045, 8, 32)), auraRingMat);
  auraRing.rotation.x = Math.PI * 0.48;
  auraRing.visible = false;
  bodyPivot.add(auraRing);

  root.scale.setScalar(def.scale);

  return {
    root,
    bodyPivot,
    headGroup,
    leftWingPivot,
    rightWingPivot,
    leftOuterWing,
    rightOuterWing,
    leftWingTip,
    rightWingTip,
    tailPivot,
    leftLegPivot,
    rightLegPivot,
    carriedEgg,
    teamRing,
    auraMesh,
    auraRing,
    flashMaterials,
    baseEmissives,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export function animateBirdRig(
  rig: BirdRig,
  params: {
    time: number;
    speed: number;
    isGrounded: boolean;
    isDiving: boolean;
    flapPhase: number;
    pitch: number;
    bank: number;
    attackAnimTimer: number;
    hurtFlashTimer: number;
    emoteSpinTimer: number;
  },
): void {
  const {
    time,
    speed,
    isGrounded,
    isDiving,
    flapPhase,
    pitch,
    bank,
    attackAnimTimer,
    hurtFlashTimer,
    emoteSpinTimer,
  } = params;

  if (emoteSpinTimer > 0) {
    rig.bodyPivot.rotation.z = emoteSpinTimer * Math.PI * 6;
  } else {
    rig.bodyPivot.rotation.z = bank;
  }

  rig.bodyPivot.rotation.x =
    -pitch + (attackAnimTimer > 0 ? Math.sin(attackAnimTimer * 28) * 0.45 : 0);

  if (isGrounded) {
    const walkAmp = Math.min(1, speed / 8) * 0.55;
    rig.leftWingPivot.rotation.z = 0.68;
    rig.rightWingPivot.rotation.z = -0.68;
    rig.leftWingPivot.rotation.x = 0.25;
    rig.rightWingPivot.rotation.x = 0.25;
    rig.leftOuterWing.rotation.z = 0.35;
    rig.rightOuterWing.rotation.z = -0.35;
    rig.leftLegPivot.rotation.x = Math.sin(time * 12) * walkAmp;
    rig.rightLegPivot.rotation.x = -Math.sin(time * 12) * walkAmp;
    rig.tailPivot.rotation.x = 0.14 + Math.sin(time * 4) * 0.05;
  } else if (isDiving) {
    rig.leftWingPivot.rotation.z = 0.45;
    rig.rightWingPivot.rotation.z = -0.45;
    rig.leftWingPivot.rotation.y = 0.68;
    rig.rightWingPivot.rotation.y = -0.68;
    rig.leftOuterWing.rotation.z = 0.42;
    rig.rightOuterWing.rotation.z = -0.42;
    rig.leftLegPivot.rotation.x = -0.82;
    rig.rightLegPivot.rotation.x = -0.82;
    rig.tailPivot.rotation.x = -0.18;
  } else {
    const flapAmp = speed > 22 ? 0.56 : 0.72;
    const flapVal = Math.sin(flapPhase) * flapAmp;
    const outerLag = Math.sin(flapPhase - 0.55) * 0.44;

    rig.leftWingPivot.rotation.y = 0;
    rig.rightWingPivot.rotation.y = 0;
    rig.leftWingPivot.rotation.x = 0;
    rig.rightWingPivot.rotation.x = 0;

    rig.leftWingPivot.rotation.z = -flapVal;
    rig.rightWingPivot.rotation.z = flapVal;
    rig.leftOuterWing.rotation.z = -outerLag;
    rig.rightOuterWing.rotation.z = outerLag;

    rig.leftLegPivot.rotation.x = -0.65;
    rig.rightLegPivot.rotation.x = -0.65;
    rig.tailPivot.rotation.x = Math.sin(flapPhase * 0.5) * 0.12;
  }

  rig.headGroup.rotation.y = Math.sin(time * 2.2) * 0.06;

  if (rig.auraRing.visible) {
    rig.auraRing.rotation.z = time * 4.5;
    rig.auraRing.rotation.y = Math.sin(time * 3) * 0.25;
  }

  const flashOn = hurtFlashTimer > 0;
  for (let i = 0; i < rig.flashMaterials.length; i++) {
    const mat = rig.flashMaterials[i];
    if (flashOn) {
      mat.emissive.setHex(0xffffff);
      mat.emissiveIntensity = 0.85;
    } else {
      mat.emissive.copy(rig.baseEmissives[i]);
      mat.emissiveIntensity = 0.0;
    }
  }
}
