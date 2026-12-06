import * as THREE from 'three';
import { MAP_BY_ID } from '../data/maps';
import { MapId } from '../types/game';

export interface ObstacleCollider {
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
}

export interface WindBoostZone {
  position: THREE.Vector3;
  direction: THREE.Vector3;
  radius: number;
}

export interface BuiltMap {
  group: THREE.Group;
  groundHeightAt: (x: number, z: number) => number;
  blueNestPos: THREE.Vector3;
  redNestPos: THREE.Vector3;
  centerNestPos: THREE.Vector3;
  checkpoints: THREE.Vector3[];
  windBoosts: WindBoostZone[];
  pickupSpawns: THREE.Vector3[];
  obstacles: ObstacleCollider[];
  ambientMeshes: THREE.Object3D[];
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createProceduralSurfaceTexture(
  baseHex: string,
  accentHex: string,
  pattern: 'grass' | 'snow' | 'asphalt' | 'stone',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(
    pattern === 'grass' ? 101 : pattern === 'snow' ? 202 : pattern === 'asphalt' ? 303 : 404,
  );

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (pattern === 'asphalt') {
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(rand() * 256, rand() * 256, 2.5, 2.5);
    }
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 14]);
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();
  } else {
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = i % 3 === 0 ? accentHex : i % 2 === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)';
      ctx.globalAlpha = 0.2;
      ctx.beginPath();
      ctx.arc(rand() * 256, rand() * 256, 1.2 + rand() * 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

function createNoiseBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(909);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1200; i++) {
    const v = Math.floor(75 + rand() * 110);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * 128, rand() * 128, 2 + rand() * 4, 2 + rand() * 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

function createSkyscraperWindowTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = 256;
  mapCanvas.height = 512;
  const mCtx = mapCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 256;
  emCanvas.height = 512;
  const eCtx = emCanvas.getContext('2d')!;

  mCtx.fillStyle = '#182234';
  mCtx.fillRect(0, 0, 256, 512);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 256, 512);

  const rand = seededRand(777);
  const cols = 8;
  const rows = 24;
  const cellW = 256 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = rand() > 0.34;
      const warm = rand() > 0.3;
      const x = c * cellW + 5;
      const y = r * cellH + 4;
      const w = cellW - 10;
      const h = cellH - 8;

      if (lit) {
        const col = warm ? '#fde68a' : '#bae6fd';
        mCtx.fillStyle = col;
        mCtx.fillRect(x, y, w, h);
        eCtx.fillStyle = warm ? '#f59e0b' : '#38bdf8';
        eCtx.fillRect(x, y, w, h);
      } else {
        mCtx.fillStyle = '#24324a';
        mCtx.fillRect(x, y, w, h);
      }
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap };
}

export function createGroundSampler(mapId: MapId): (x: number, z: number) => number {
  return (x: number, z: number) => {
    const r = Math.hypot(x, z);

    if (mapId === 'jungle') {
      // Smooth coastal archipelago plateau dropping into shimmering ocean past r = 122
      const hills =
        Math.sin(x * 0.032) * Math.cos(z * 0.032) * 5.8 +
        Math.sin((x - z) * 0.018) * 3.2;
      const lagoonCurve = Math.sin(z * 0.028) * 24;
      const lagoonDip = Math.exp(-Math.pow((x - lagoonCurve) / 15, 2)) * -5.2;
      const northHeadland =
        Math.exp(-((x * x) / 1400 + Math.pow(z + 88, 2) / 700)) * 11.5;

      // Flatten base nest clearings at (-82, 0) & (82, 0)
      const dBlue = Math.hypot(x + 82, z);
      const dRed = Math.hypot(x - 82, z);
      const nestFlatten =
        Math.exp(-(dBlue * dBlue) / 360) + Math.exp(-(dRed * dRed) / 360);

      // Gentle shoreline descent into ocean water (waterY = -1.4)
      const oceanSlope = Math.max(0, r - 108) * 0.48;
      const raw = 3.2 + hills + lagoonDip + northHeadland - oceanSlope;
      const clamped = Math.max(-4.2, raw);
      const blend = Math.min(1, nestFlatten);
      return clamped * (1 - blend) + 4.8 * blend;
    }

    if (mapId === 'frozen') {
      // Dramatic alpine amphitheater + frozen mirror lake in center (r < 32)
      const lakeMask = r < 30 ? 0 : Math.min(1, (r - 30) / 16);
      const ridges =
        (Math.abs(Math.sin(x * 0.028) * Math.cos(z * 0.028)) * 12.5 +
          Math.cos(x * 0.016 + z * 0.014) * 3.5) *
        lakeMask;
      const outerRim = Math.max(0, r - 105) * 0.45 - Math.max(0, r - 128) * 1.1;

      const dBlue = Math.hypot(x + 82, z);
      const dRed = Math.hypot(x - 82, z);
      const nestFlatten = Math.min(
        1,
        Math.exp(-(dBlue * dBlue) / 380) + Math.exp(-(dRed * dRed) / 380),
      );
      const lakeY = -1.2;
      const raw = Math.max(-3.8, lakeY + ridges + outerRim);
      return raw * (1 - nestFlatten) + 5.5 * nestFlatten;
    }

    if (mapId === 'urban') {
      // Elevated coastal city harbor peninsula (waterY = -2.2)
      if (r < 124) return 0.4;
      const edgeT = Math.min(1, (r - 124) / 10);
      return 0.4 - edgeT * 3.8;
    }

    // Sky Islands: 5 monumental floating terraced islands over cloud sea (y = -18)
    const dCenter = Math.hypot(x, z);
    const dBlue = Math.hypot(x + 82, z);
    const dRed = Math.hypot(x - 82, z);
    const dNorth = Math.hypot(x, z + 78);
    const dSouth = Math.hypot(x, z - 78);

    if (dCenter < 38) return 10 + Math.cos(dCenter * 0.06) * 1.2;
    if (dBlue < 26) return 12;
    if (dRed < 26) return 12;
    if (dNorth < 24) return 18;
    if (dSouth < 24) return 18;
    return -18;
  };
}

export function buildMapScene(
  mapId: MapId,
  maxAnisotropy: number,
  graphicsQuality: 'low' | 'medium' | 'high',
): BuiltMap {
  const def = MAP_BY_ID[mapId] ?? MAP_BY_ID.jungle;
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const obstacles: ObstacleCollider[] = [];
  const windBoosts: WindBoostZone[] = [];
  const ambientMeshes: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const groundHeightAt = createGroundSampler(mapId);

  const terrainTex = createProceduralSurfaceTexture(
    '#ffffff',
    def.accentColor,
    mapId === 'frozen' ? 'snow' : mapId === 'urban' ? 'asphalt' : mapId === 'sky' ? 'stone' : 'grass',
  );
  terrainTex.anisotropy = maxAnisotropy;
  const terrainBump = createNoiseBumpTexture();
  terrainBump.anisotropy = maxAnisotropy;
  textures.push(terrainTex, terrainBump);

  // Helper: Multi-tiered Faceted Cliff Monolith with Boulder Skirt
  const buildSculptedCliff = (
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
    rockHex: string,
    capHex?: string,
    seed = 1,
    registerCollision = true,
  ) => {
    const cliffGroup = new THREE.Group();
    const rockGeo = trackGeo(new THREE.CylinderGeometry(radius * 0.54, radius * 1.22, height, 9, 4));
    const pos = rockGeo.attributes.position;
    const rand = seededRand(seed);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const strata = 0.84 + Math.sin(ang * 3 + vy * 0.22 + seed) * 0.16 + (rand() - 0.5) * 0.1;
      pos.setXYZ(i, vx * strata, vy, vz * strata);
    }
    rockGeo.computeVertexNormals();
    const rockMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: rockHex,
        roughness: 0.9,
        metalness: 0.04,
        flatShading: true,
        bumpMap: terrainBump,
        bumpScale: 0.14,
      }),
    );
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(0, height * 0.5, 0);
    rock.castShadow = true;
    rock.receiveShadow = true;
    cliffGroup.add(rock);

    // Base boulder cluster to ground cliff naturally into terrain/water
    for (let b = 0; b < 3; b++) {
      const ba = (b / 3) * Math.PI * 2 + seed;
      const bGeo = trackGeo(new THREE.DodecahedronGeometry(radius * (0.42 + (b % 2) * 0.14), 0));
      const boulder = new THREE.Mesh(bGeo, rockMat);
      boulder.position.set(Math.cos(ba) * radius * 0.85, radius * 0.22, Math.sin(ba) * radius * 0.85);
      boulder.scale.set(1.2, 0.72, 1.0);
      boulder.rotation.y = ba;
      boulder.castShadow = true;
      boulder.receiveShadow = true;
      cliffGroup.add(boulder);
    }

    if (capHex) {
      const capGeo = trackGeo(new THREE.CylinderGeometry(radius * 0.5, radius * 0.62, 1.6, 9));
      const capMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: capHex,
          roughness: 0.84,
          flatShading: true,
        }),
      );
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(0, height + 0.45, 0);
      cap.receiveShadow = true;
      cliffGroup.add(cap);
    }

    cliffGroup.position.set(x, y, z);
    group.add(cliffGroup);

    if (registerCollision) {
      obstacles.push({
        x,
        z,
        radius: radius * 0.9,
        minY: y - 2,
        maxY: y + height + 1.5,
      });
    }
  };

  // Helper: Monumental Fly-Through Stone / Ice Arch (zero middle collider so birds fly straight through!)
  const buildFlyThroughArch = (
    cx: number,
    baseY: number,
    cz: number,
    span: number,
    height: number,
    rotY: number,
    rockHex: string,
    capHex: string,
    seed: number,
  ) => {
    const archGroup = new THREE.Group();
    archGroup.position.set(cx, baseY, cz);
    archGroup.rotation.y = rotY;

    const rockMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: rockHex,
        roughness: 0.88,
        metalness: 0.05,
        flatShading: true,
        bumpMap: terrainBump,
        bumpScale: 0.14,
      }),
    );
    const capMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: capHex,
        roughness: 0.8,
        flatShading: true,
      }),
    );

    const halfSpan = span * 0.5;
    const pillarR = span * 0.24;

    // Two outer buttress pillars + collision registered ONLY on left/right pillar centers
    [-1, 1].forEach((side) => {
      const pGeo = trackGeo(
        new THREE.CylinderGeometry(pillarR * 0.78, pillarR * 1.15, height * 0.72, 8, 2),
      );
      const pos = pGeo.attributes.position;
      const rand = seededRand(seed + (side === 1 ? 19 : 7));
      for (let i = 0; i < pos.count; i++) {
        const j = 0.88 + rand() * 0.22;
        pos.setX(i, pos.getX(i) * j);
        pos.setZ(i, pos.getZ(i) * j);
      }
      pGeo.computeVertexNormals();
      const pillar = new THREE.Mesh(pGeo, rockMat);
      pillar.position.set(side * halfSpan, height * 0.34, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      archGroup.add(pillar);

      // Compute world-space coordinates for pillar collider
      const worldX = cx + Math.cos(rotY) * (side * halfSpan);
      const worldZ = cz - Math.sin(rotY) * (side * halfSpan);
      obstacles.push({
        x: worldX,
        z: worldZ,
        radius: pillarR * 0.92,
        minY: baseY - 4,
        maxY: baseY + height * 0.72,
      });
    });

    // Sculpted geological stone bridge arch (seamless flat-shaded curved span)
    const archSpanGeo = trackGeo(
      new THREE.TorusGeometry(halfSpan, pillarR * 0.58, 6, 14, Math.PI),
    );
    archSpanGeo.scale(1.0, (height * 0.42) / halfSpan, 1.15);
    const archSpan = new THREE.Mesh(archSpanGeo, rockMat);
    archSpan.position.set(0, height * 0.56, 0);
    archSpan.castShadow = true;
    archSpan.receiveShadow = true;
    archGroup.add(archSpan);

    // Grassy / snowy crest ridge along top of the arch
    const crestGeo = trackGeo(
      new THREE.TorusGeometry(halfSpan, pillarR * 0.34, 5, 12, Math.PI * 0.72),
    );
    crestGeo.rotateZ(Math.PI * 0.14);
    crestGeo.scale(1.0, (height * 0.42) / halfSpan, 0.9);
    const crest = new THREE.Mesh(crestGeo, capMat);
    crest.position.set(0, height * 0.56 + pillarR * 0.32, 0);
    crest.receiveShadow = true;
    archGroup.add(crest);

    group.add(archGroup);
  };

  // Helper: Instanced Layered Conifer Pine Forest (Trunk + 3 Stacked Conifer Cone Tiers)
  const addLayeredConifers = (
    positions: { x: number; y: number; z: number; scale: number; skipCollider?: boolean }[],
    barkHex: string,
    tierColors: [string, string, string],
  ) => {
    if (positions.length === 0) return;
    const count = positions.length;

    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.85, 8.5, 7));
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: barkHex, roughness: 0.94 }));

    const tier1Geo = trackGeo(new THREE.ConeGeometry(4.2, 7.2, 7));
    const tier2Geo = trackGeo(new THREE.ConeGeometry(3.3, 6.4, 7));
    const tier3Geo = trackGeo(new THREE.ConeGeometry(2.2, 5.4, 7));

    const t1Mat = trackMat(
      new THREE.MeshStandardMaterial({ color: tierColors[0], roughness: 0.84, flatShading: true }),
    );
    const t2Mat = trackMat(
      new THREE.MeshStandardMaterial({ color: tierColors[1], roughness: 0.8, flatShading: true }),
    );
    const t3Mat = trackMat(
      new THREE.MeshStandardMaterial({ color: tierColors[2], roughness: 0.76, flatShading: true }),
    );

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const t1 = new THREE.InstancedMesh(tier1Geo, t1Mat, count);
    const t2 = new THREE.InstancedMesh(tier2Geo, t2Mat, count);
    const t3 = new THREE.InstancedMesh(tier3Geo, t3Mat, count);
    [trunks, t1, t2, t3].forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
    });

    const dummy = new THREE.Object3D();
    positions.forEach((p, idx) => {
      const s = p.scale;
      dummy.rotation.set(0, idx * 1.13, 0);
      dummy.scale.set(s, s, s);

      dummy.position.set(p.x, p.y + 4.1 * s, p.z);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 8.6 * s, p.z);
      dummy.updateMatrix();
      t1.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 12.1 * s, p.z);
      dummy.updateMatrix();
      t2.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 15.2 * s, p.z);
      dummy.updateMatrix();
      t3.setMatrixAt(idx, dummy.matrix);

      if (!p.skipCollider) {
        obstacles.push({ x: p.x, z: p.z, radius: 1.5 * s, minY: p.y, maxY: p.y + 16.5 * s });
      }
    });

    [trunks, t1, t2, t3].forEach((m) => {
      m.computeBoundingSphere();
      group.add(m);
    });
  };

  // Helper: Tropical Coastal Palms
  const addTropicalPalms = (
    positions: { x: number; y: number; z: number; scale: number; rot: number }[],
  ) => {
    if (positions.length === 0) return;
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 }));
    const frondMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        roughness: 0.68,
        side: THREE.DoubleSide,
        flatShading: true,
      }),
    );
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.56, 12.5, 6));
    const frondGeo = trackGeo(new THREE.ConeGeometry(1.1, 5.8, 4));
    frondGeo.scale(1.0, 1.0, 0.22);

    positions.forEach((p) => {
      const palm = new THREE.Group();
      palm.position.set(p.x, p.y, p.z);
      palm.rotation.y = p.rot;
      palm.scale.setScalar(p.scale);

      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set(0.7, 6.0, 0);
      trunk.rotation.z = -0.14;
      trunk.castShadow = true;
      palm.add(trunk);

      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(frondGeo, frondMat);
        frond.position.set(1.5 + Math.cos(a) * 2.1, 11.7, Math.sin(a) * 2.1);
        frond.rotation.y = -a + Math.PI * 0.5;
        frond.rotation.x = Math.PI * 0.62;
        frond.castShadow = true;
        palm.add(frond);
      }

      group.add(palm);
      obstacles.push({
        x: p.x,
        z: p.z,
        radius: 1.0 * p.scale,
        minY: p.y,
        maxY: p.y + 12.5 * p.scale,
      });
    });
  };

  // 1. Sculpted Vertex-Colored Terrain (or Sky Islands Archipelago)
  if (mapId !== 'sky') {
    const segs = graphicsQuality === 'low' ? 44 : 76;
    const terrainGeo = trackGeo(new THREE.PlaneGeometry(360, 360, segs, segs));
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const cTemp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = groundHeightAt(x, z);
      posAttr.setY(i, y);

      if (mapId === 'jungle') {
        if (y < -1.4) {
          cTemp.set('#0b5e75');
        } else if (y < 1.15) {
          cTemp.set('#d4b079'); // warm coastal sand
        } else if (y < 8.6) {
          cTemp.set('#1f6137'); // rich emerald jungle turf
        } else {
          cTemp.set('#9e8264'); // sandstone cliffs
        }
      } else if (mapId === 'frozen') {
        if (y < -0.5) {
          cTemp.set('#2b9cd8');
        } else if (y < 11) {
          cTemp.set('#dbe4ee');
        } else {
          cTemp.set('#55657a');
        }
      } else {
        // Urban harbor plaza & boardwalk
        const dist = Math.hypot(x, z);
        if (dist > 123) {
          cTemp.set('#7a899c');
        } else if (Math.abs(x) < 10 || Math.abs(z) < 10) {
          cTemp.set('#283548');
        } else {
          cTemp.set('#162030');
        }
      }

      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: terrainTex,
        bumpMap: terrainBump,
        bumpScale: 0.09,
        roughness: mapId === 'frozen' ? 0.44 : mapId === 'urban' ? 0.65 : 0.86,
        metalness: mapId === 'frozen' ? 0.14 : 0.04,
      }),
    );
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);
  } else {
    // Monumental Floating Islands with Faceted Rock Undersides & Grassy Terraces
    const islandSpecs = [
      { x: 0, z: 0, r: 38, y: 10 },
      { x: -82, z: 0, r: 26, y: 12 },
      { x: 82, z: 0, r: 26, y: 12 },
      { x: 0, z: -78, r: 24, y: 18 },
      { x: 0, z: 78, r: 24, y: 18 },
    ];
    const topMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: terrainTex,
        bumpMap: terrainBump,
        bumpScale: 0.08,
        color: '#257a42',
        roughness: 0.82,
      }),
    );
    const rimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#8f7760',
        roughness: 0.9,
        flatShading: true,
      }),
    );
    const rockMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#4e5d70',
        roughness: 0.92,
        flatShading: true,
        bumpMap: terrainBump,
        bumpScale: 0.15,
      }),
    );

    islandSpecs.forEach((isl, idx) => {
      const topGeo = trackGeo(new THREE.CylinderGeometry(isl.r, isl.r * 0.94, 2.8, 22));
      const top = new THREE.Mesh(topGeo, topMat);
      top.position.set(isl.x, isl.y - 1.4, isl.z);
      top.receiveShadow = true;
      top.castShadow = true;
      group.add(top);

      // Rocky stepped shelf collar
      const rimGeo = trackGeo(new THREE.CylinderGeometry(isl.r * 0.96, isl.r * 0.82, 4.4, 14));
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(isl.x, isl.y - 4.4, isl.z);
      rim.castShadow = true;
      group.add(rim);

      // Jagged tapered rock cone underside
      const underGeo = trackGeo(new THREE.ConeGeometry(isl.r * 0.84, isl.r * 1.35, 11, 2));
      underGeo.rotateX(Math.PI);
      const uPos = underGeo.attributes.position;
      const rand = seededRand(500 + idx * 17);
      for (let i = 0; i < uPos.count; i++) {
        const j = 0.85 + rand() * 0.28;
        uPos.setX(i, uPos.getX(i) * j);
        uPos.setZ(i, uPos.getZ(i) * j);
      }
      underGeo.computeVertexNormals();
      const under = new THREE.Mesh(underGeo, rockMat);
      under.position.set(isl.x, isl.y - 6.2 - isl.r * 0.675, isl.z);
      group.add(under);
    });
  }

  // 2. Per-Map Landmarks, Fly-Through Arches, Forests & Architecture
  const randWorld = seededRand(4242);

  if (mapId === 'jungle') {
    // Dramatic Coastal Fly-Through Sandstone Arches framing the emerald bay
    buildFlyThroughArch(12, -1.5, -24, 44, 34, -0.45, '#b89674', '#1f6137', 101);
    buildFlyThroughArch(-42, 0.5, 48, 36, 28, -0.58, '#ab8a68', '#1f6137', 202);

    // Towering Coastal Sea Stacks & Cliff Promontories
    buildSculptedCliff(0, -2, -104, 24, 44, '#8c745c', '#1f6137', 11);
    buildSculptedCliff(-68, -2, -78, 17, 34, '#a18569', '#1f6137', 22);
    buildSculptedCliff(68, -2, -74, 18, 36, '#967c62', '#21693c', 33);
    buildSculptedCliff(76, -1.5, 64, 16, 28, '#a68b6f', '#1f6137', 44);
    buildSculptedCliff(-98, -2.5, 62, 19, 32, '#8d755d', '#21693c', 55);

    // Cascading Waterfall off North Cliff into Emerald Lagoon
    const fallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#a5f3fc',
        emissive: '#06b6d4',
        emissiveIntensity: 0.42,
        roughness: 0.1,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      }),
    );
    const fall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(11, 41)), fallMat);
    fall.position.set(0, 19, -85);
    group.add(fall);

    const splashRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(4, 10, 24)),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: '#e0f2fe',
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
        }),
      ),
    );
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.position.set(0, -1.25, -82);
    group.add(splashRing);

    // Layered Conifer Pine Forest across headlands & ridges
    const pines: { x: number; y: number; z: number; scale: number; skipCollider?: boolean }[] = [];
    const pineCount = graphicsQuality === 'low' ? 34 : 62;
    for (let i = 0; i < pineCount; i++) {
      const angle = i * 2.39996;
      const dist = 22 + ((i * 29) % 86);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (Math.hypot(x + 82, z) < 16 || Math.hypot(x - 82, z) < 16) continue;
      if (Math.hypot(x, z + 52) < 20) continue; // Keep arch opening clear
      const gy = groundHeightAt(x, z);
      if (gy < 1.8) continue;
      pines.push({ x, y: gy - 0.3, z, scale: 0.8 + (i % 4) * 0.18 });
    }
    // Perched pines grounded on top of sea stacks & the relocated coastal arch!
    pines.push(
      { x: -5, y: 24.5, z: -15, scale: 0.68, skipCollider: true },
      { x: 29, y: 24.5, z: -33, scale: 0.65, skipCollider: true },
      { x: -68, y: 31.8, z: -78, scale: 0.85, skipCollider: true },
      { x: 68, y: 33.8, z: -74, scale: 0.82, skipCollider: true },
    );
    addLayeredConifers(pines, '#4a2f1d', ['#14532d', '#15803d', '#22c55e']);

    // Coastal Palms along sandy coves & beaches
    const palms: { x: number; y: number; z: number; scale: number; rot: number }[] = [];
    const palmCount = graphicsQuality === 'low' ? 14 : 24;
    for (let i = 0; i < palmCount; i++) {
      const a = (i / palmCount) * Math.PI * 2 + 0.3;
      const r = 98 + (i % 3) * 6;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const gy = groundHeightAt(x, z);
      if (gy > -0.3 && gy < 4.5) {
        palms.push({ x, y: gy - 0.2, z, scale: 0.9 + (i % 3) * 0.18, rot: randWorld() * Math.PI * 2 });
      }
    }
    addTropicalPalms(palms);
  } else if (mapId === 'frozen') {
    // Mirror Frozen Central Lake
    const lakeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        roughness: 0.08,
        metalness: 0.5,
      }),
    );
    const lake = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(33, 36)), lakeMat);
    lake.rotation.x = -Math.PI / 2;
    lake.position.y = -0.55;
    lake.receiveShadow = true;
    group.add(lake);

    // Monumental Carved Ice & Granite Fly-Through Arches
    buildFlyThroughArch(0, -1.0, -54, 40, 32, 0.0, '#7dd3fc', '#f8fafc', 303);
    buildFlyThroughArch(0, -0.5, 58, 38, 30, 0.18, '#64748b', '#e2e8f0', 404);

    // Alpine Ridge Peaks
    buildSculptedCliff(-72, -1, -76, 18, 38, '#64748b', '#f8fafc', 61);
    buildSculptedCliff(74, -1, -72, 19, 40, '#475569', '#f1f5f9', 62);
    buildSculptedCliff(-74, -1, 74, 17, 35, '#64748b', '#f8fafc', 63);
    buildSculptedCliff(76, -1, 70, 18, 34, '#475569', '#f1f5f9', 64);

    // Glowing Crystal Clusters (Emissive Ice Shards)
    const crystalCount = graphicsQuality === 'low' ? 18 : 30;
    const crystalGeo = trackGeo(new THREE.ConeGeometry(2.8, 18, 5));
    const crystalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#7dd3fc',
        emissive: '#0284c7',
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.35,
        flatShading: true,
      }),
    );
    const crystals = new THREE.InstancedMesh(crystalGeo, crystalMat, crystalCount);
    crystals.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < crystalCount; i++) {
      const a = i * 2.39996;
      const dist = 36 + ((i * 27) % 74);
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      if (Math.hypot(x + 82, z) < 16 || Math.hypot(x - 82, z) < 16) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        crystals.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const gy = groundHeightAt(x, z);
      const s = 0.7 + (i % 4) * 0.25;
      dummy.position.set(x, gy + 7.5 * s, z);
      dummy.rotation.set((i % 2 === 0 ? 1 : -1) * 0.12, a, (i % 3 - 1) * 0.12);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      crystals.setMatrixAt(i, dummy.matrix);
      obstacles.push({ x, z, radius: 2.3 * s, minY: gy, maxY: gy + 16 * s });
    }
    crystals.computeBoundingSphere();
    group.add(crystals);

    // Snow-dusted Alpine Conifers
    const spruces: { x: number; y: number; z: number; scale: number }[] = [];
    const spruceCount = graphicsQuality === 'low' ? 24 : 44;
    for (let i = 0; i < spruceCount; i++) {
      const a = i * 2.39996 + 0.8;
      const dist = 38 + ((i * 23) % 76);
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      if (Math.hypot(x + 82, z) < 16 || Math.hypot(x - 82, z) < 16) continue;
      const gy = groundHeightAt(x, z);
      if (gy < 0.8) continue;
      spruces.push({ x, y: gy - 0.3, z, scale: 0.75 + (i % 4) * 0.15 });
    }
    addLayeredConifers(spruces, '#3b281c', ['#0f3d3e', '#1e6b6b', '#e2e8f0']);
  } else if (mapId === 'urban') {
    const winTex = createSkyscraperWindowTextures();
    winTex.map.anisotropy = maxAnisotropy;
    winTex.emissiveMap.anisotropy = maxAnisotropy;
    textures.push(winTex.map, winTex.emissiveMap);

    const towerMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: winTex.map,
        emissiveMap: winTex.emissiveMap,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.55,
      }),
    );
    const frameMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45, metalness: 0.6 }),
    );
    const beaconMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 1.4,
      }),
    );

    const blocks: [number, number, number, number, number][] = [
      [-38, -42, 16, 48, 16],
      [38, -42, 16, 38, 16],
      [-38, 42, 16, 40, 16],
      [38, 42, 16, 54, 16],
      [0, -68, 22, 64, 16],
      [0, 68, 22, 50, 16],
      [-92, -46, 18, 52, 18],
      [92, 46, 18, 52, 18],
      [-92, 46, 18, 44, 18],
      [92, -46, 18, 46, 18],
      [-58, -86, 16, 36, 16],
      [58, -86, 16, 42, 16],
      [-58, 86, 16, 42, 16],
      [58, 86, 16, 34, 16],
    ];

    blocks.forEach(([x, z, w, h, d]) => {
      const main = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), towerMat);
      main.position.set(x, h * 0.5 + 0.4, z);
      main.castShadow = true;
      main.receiveShadow = true;
      group.add(main);

      // Stepped crown + rooftop spire beacon
      const crown = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(w * 0.65, 5, d * 0.65)),
        frameMat,
      );
      crown.position.set(x, h + 2.9, z);
      crown.castShadow = true;
      group.add(crown);

      const antenna = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.3, 9, 6)), frameMat);
      antenna.position.set(x, h + 9.5, z);
      group.add(antenna);

      const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.55, 8, 8)), beaconMat);
      beacon.position.set(x, h + 14.2, z);
      group.add(beacon);

      obstacles.push({
        x,
        z,
        radius: Math.max(w, d) * 0.56,
        minY: 0,
        maxY: h + 5.5,
      });
    });

    // Grand Crimson Suspension Bridge Arch in Center Plaza (wide clear fly-through!)
    const bridgeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.32, metalness: 0.5 }),
    );
    const mainArch = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(28, 1.35, 10, 32, Math.PI)),
      bridgeMat,
    );
    mainArch.position.set(0, 0.4, 0);
    mainArch.castShadow = true;
    group.add(mainArch);

    // Harbor Seawall Ring
    const wall = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(122, 126, 48)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.75 })),
    );
    wall.rotation.x = -Math.PI / 2;
    wall.position.y = 0.48;
    group.add(wall);
  } else if (mapId === 'sky') {
    // Monumental Marble Fly-Through Temple Arch on Central Floating Island
    buildFlyThroughArch(0, 10, 0, 36, 32, Math.PI * 0.35, '#e2e8f0', '#257a42', 707);

    // Flanking Ancient Marble Pillars around Central Plaza
    const pillarMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65, metalness: 0.08 }),
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.35;
      const px = Math.cos(a) * 29;
      const pz = Math.sin(a) * 29;
      const pillar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 1.8, 18, 10)), pillarMat);
      pillar.position.set(px, 19, pz);
      pillar.castShadow = true;
      group.add(pillar);
      obstacles.push({ x: px, z: pz, radius: 2.0, minY: 10, maxY: 28 });
    }

    // Floating Glowing Crystal Shards orbiting Sky Islands
    const shardGeo = trackGeo(new THREE.OctahedronGeometry(2.6, 0));
    shardGeo.scale(0.65, 2.2, 0.65);
    const shardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#c084fc',
        emissive: '#9333ea',
        emissiveIntensity: 0.75,
        roughness: 0.15,
        metalness: 0.4,
      }),
    );
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const dist = 54 + (i % 3) * 18;
      const shard = new THREE.Mesh(shardGeo, shardMat);
      shard.position.set(Math.cos(a) * dist, 18 + (i % 4) * 5, Math.sin(a) * dist);
      group.add(shard);
      ambientMeshes.push(shard);
    }

    // 3 Luminous Sky Waterfalls plunging into the clouds
    const skyFallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        emissive: '#38bdf8',
        emissiveIntensity: 0.5,
        roughness: 0.12,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
      }),
    );
    [
      { x: 0, y: -3, z: 36.5, rot: 0, h: 28 },
      { x: 0, y: 4, z: -55.5, rot: Math.PI, h: 28 },
      { x: 0, y: 4, z: 55.5, rot: 0, h: 28 },
    ].forEach((wf) => {
      const f = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.5, wf.h)), skyFallMat);
      f.position.set(wf.x, wf.y, wf.z);
      f.rotation.y = wf.rot;
      group.add(f);
    });

    // Conifer Trees across floating islands
    const skyPines: { x: number; y: number; z: number; scale: number }[] = [
      { x: -88, y: 11.8, z: -12, scale: 0.85 },
      { x: -78, y: 11.8, z: 14, scale: 0.92 },
      { x: 88, y: 11.8, z: 12, scale: 0.88 },
      { x: 78, y: 11.8, z: -14, scale: 0.82 },
      { x: -12, y: 17.8, z: -84, scale: 0.9 },
      { x: 12, y: 17.8, z: -74, scale: 0.8 },
      { x: -12, y: 17.8, z: 82, scale: 0.86 },
      { x: 14, y: 17.8, z: 72, scale: 0.92 },
    ];
    addLayeredConifers(skyPines, '#5c3a21', ['#15803d', '#22c55e', '#86efac']);
  }

  // 3. SkyDome renders high-detail volumetric cumulus clouds across the horizon (no boxy sphere clouds needed)

  // 4. Sculpted Team Nests & Glowing Rune Beacons
  const blueNestPos = new THREE.Vector3(-82, groundHeightAt(-82, 0), 0);
  const redNestPos = new THREE.Vector3(82, groundHeightAt(82, 0), 0);
  const centerNestPos = new THREE.Vector3(0, groundHeightAt(0, 0), 0);

  const buildNestMesh = (pos: THREE.Vector3, colorHex: string) => {
    const nestGroup = new THREE.Group();
    const strawMat = trackMat(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.92 }));
    const glowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      }),
    );
    const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(4.6, 1.05, 8, 24)), strawMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.75;
    rim.castShadow = true;
    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.3, 4.8, 0.7, 20)), strawMat);
    base.position.y = 0.35;
    base.receiveShadow = true;
    const beacon = new THREE.Mesh(trackGeo(new THREE.RingGeometry(5.2, 6.0, 28)), glowMat);
    beacon.rotation.x = -Math.PI / 2;
    beacon.position.y = 0.14;
    nestGroup.add(rim, base, beacon);
    nestGroup.position.copy(pos);
    group.add(nestGroup);
  };

  buildNestMesh(blueNestPos, '#38bdf8');
  buildNestMesh(redNestPos, '#f43f5e');
  buildNestMesh(centerNestPos, '#facc15');

  // 5. Scenic Race Checkpoints (weaving around cliffs & arches!)
  const checkpoints: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 84 + Math.sin(i * 2) * 18;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const gy = groundHeightAt(x, z);
    checkpoints.push(new THREE.Vector3(x, Math.max(14, gy + 16 + (i % 3) * 6), z));
  }

  // 6. Wind Boost Zones
  for (let i = 0; i < 4; i++) {
    const cp = checkpoints[i * 2];
    const next = checkpoints[(i * 2 + 1) % checkpoints.length];
    const dir = next.clone().sub(cp).normalize();
    windBoosts.push({
      position: cp.clone().lerp(next, 0.5),
      direction: dir,
      radius: 8.5,
    });
  }

  // 7. 9 Pickup Spawns across central arena & wing islands
  const pickupSpawns: THREE.Vector3[] = [
    new THREE.Vector3(0, groundHeightAt(0, 0) + 6, 0),
    new THREE.Vector3(-42, groundHeightAt(-42, 0) + 9, 0),
    new THREE.Vector3(42, groundHeightAt(42, 0) + 9, 0),
    new THREE.Vector3(0, groundHeightAt(0, -52) + 12, -52),
    new THREE.Vector3(0, groundHeightAt(0, 52) + 12, 52),
    new THREE.Vector3(-56, groundHeightAt(-56, -52) + 11, -52),
    new THREE.Vector3(56, groundHeightAt(56, 52) + 11, 52),
    new THREE.Vector3(-56, groundHeightAt(-56, 52) + 11, 52),
    new THREE.Vector3(56, groundHeightAt(56, -52) + 11, -52),
  ];

  return {
    group,
    groundHeightAt,
    blueNestPos,
    redNestPos,
    centerNestPos,
    checkpoints,
    windBoosts,
    pickupSpawns,
    obstacles,
    ambientMeshes,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
