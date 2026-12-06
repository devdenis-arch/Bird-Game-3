import * as THREE from 'three';
import { MapId } from '../types/game';

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  sunDir: THREE.Vector3;
  update: (cameraPos: THREE.Vector3, time: number) => void;
  dispose: () => void;
}

export interface WaterSurfaceHandle {
  mesh: THREE.Mesh;
  update: (time: number) => void;
  dispose: () => void;
}

interface SkyPreset {
  zenith: string;
  midSky: string;
  horizon: string;
  sunGlow: string;
  sunCore: string;
  cloudTint: string;
  sunDir: [number, number, number];
}

export const SKY_PRESETS: Record<MapId, SkyPreset> = {
  jungle: {
    zenith: '#0c4a9e',
    midSky: '#1d8ce0',
    horizon: '#a5e1ff',
    sunGlow: '#fff0b3',
    sunCore: '#ffffff',
    cloudTint: '#ffffff',
    sunDir: [0.55, 0.42, -0.72],
  },
  frozen: {
    zenith: '#0f2862',
    midSky: '#2563eb',
    horizon: '#dbeafe',
    sunGlow: '#e0f2fe',
    sunCore: '#ffffff',
    cloudTint: '#f1f5f9',
    sunDir: [-0.48, 0.36, -0.8],
  },
  urban: {
    zenith: '#131836',
    midSky: '#7c2d56',
    horizon: '#fb923c',
    sunGlow: '#fde047',
    sunCore: '#fffbeb',
    cloudTint: '#fdba74',
    sunDir: [0.65, 0.24, -0.72],
  },
  sky: {
    zenith: '#1e3a8a',
    midSky: '#6366f1',
    horizon: '#fbcfe8',
    sunGlow: '#fef08a',
    sunCore: '#ffffff',
    cloudTint: '#fff7ed',
    sunDir: [0.5, 0.44, -0.74],
  },
};

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMidSky;
  uniform vec3 uHorizon;
  uniform vec3 uSunGlow;
  uniform vec3 uSunCore;
  uniform vec3 uCloudTint;
  uniform vec3 uSunDir;
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(13.4, 7.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.2, 1.0);

    // Three-stop Rayleigh atmosphere gradient
    vec3 sky = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, h));
    sky = mix(sky, uZenith, smoothstep(0.22, 0.85, h));

    // Below horizon blends smoothly into horizon haze
    if (dir.y < 0.0) {
      sky = mix(uHorizon, uHorizon * 0.65, clamp(-dir.y * 4.0, 0.0, 1.0));
    }

    // Mie Solar Corona + Blazing Sun Disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float mieWide = pow(sunDot, 5.0) * 0.36;
    float mieTight = pow(sunDot, 36.0) * 0.65;
    float sunDisc = smoothstep(0.9978, 0.9993, sunDot) * 2.2;
    sky += uSunGlow * (mieWide + mieTight) + uSunCore * sunDisc;

    // Procedural sunlit cumulus cloud layer in upper hemisphere
    if (dir.y > 0.025) {
      vec2 cloudUV = dir.xz / (dir.y + 0.18) * 1.45 + vec2(uTime * 0.008, uTime * 0.004);
      float c = fbm(cloudUV);
      float c2 = fbm(cloudUV * 2.1 + vec2(4.2, -2.8));
      float density = smoothstep(0.49, 0.78, c * 0.72 + c2 * 0.28);
      float horizonFade = smoothstep(0.025, 0.18, dir.y);
      float sunLit = 0.78 + 0.38 * pow(sunDot, 3.0);
      vec3 cloudCol = uCloudTint * sunLit;
      sky = mix(sky, cloudCol, density * horizonFade * 0.82);
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

export function createSkyDome(mapId: MapId): SkyDomeHandle {
  const preset = SKY_PRESETS[mapId] ?? SKY_PRESETS.jungle;
  const sunDir = new THREE.Vector3(...preset.sunDir).normalize();

  const geo = new THREE.SphereGeometry(720, 32, 20);
  const uniforms = {
    uZenith: { value: new THREE.Color(preset.zenith) },
    uMidSky: { value: new THREE.Color(preset.midSky) },
    uHorizon: { value: new THREE.Color(preset.horizon) },
    uSunGlow: { value: new THREE.Color(preset.sunGlow) },
    uSunCore: { value: new THREE.Color(preset.sunCore) },
    uCloudTint: { value: new THREE.Color(preset.cloudTint) },
    uSunDir: { value: sunDir.clone() },
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  return {
    mesh,
    sunDir,
    update: (cameraPos: THREE.Vector3, time: number) => {
      mesh.position.copy(cameraPos);
      uniforms.uTime.value = time;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

const WATER_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  uniform float uTime;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    // Gentle ocean swell
    float swell = sin(wp.x * 0.055 + uTime * 1.4) * 0.22 + cos(wp.z * 0.065 + uTime * 1.1) * 0.18;
    wp.y += swell;
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyReflect;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uOpacity;
  varying vec3 vWorldPos;

  void main() {
    vec2 p = vWorldPos.xz;
    // Multi-layered animated capillary waves for normal perturbation
    float w1 = sin(p.x * 0.26 + uTime * 2.1) * cos(p.y * 0.22 - uTime * 1.6);
    float w2 = sin((p.x + p.y) * 0.42 - uTime * 2.6);
    float w3 = cos((p.x * 0.7 - p.y * 0.5) + uTime * 3.1);

    float dx = cos(p.x * 0.26 + uTime * 2.1) * 0.12 + cos((p.x + p.y) * 0.42 - uTime * 2.6) * 0.08 - sin(p.x * 0.7 - p.y * 0.5 + uTime * 3.1) * 0.05;
    float dz = -sin(p.y * 0.22 - uTime * 1.6) * 0.11 + cos((p.x + p.y) * 0.42 - uTime * 2.6) * 0.08 + sin(p.x * 0.7 - p.y * 0.5 + uTime * 3.1) * 0.05;

    vec3 N = normalize(vec3(-dx, 1.0, -dz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);

    float dist = length(vWorldPos.xz);
    float shallowMask = 1.0 - smoothstep(45.0, 145.0, dist);
    vec3 baseWater = mix(uDeepColor, uShallowColor, shallowMask * 0.75 + (w1 * 0.5 + 0.5) * 0.14);

    // Sky Fresnel reflection
    vec3 col = mix(baseWater, uSkyReflect, clamp(fresnel * 0.85, 0.08, 0.88));

    // Crisp sun specular glitter across waves
    vec3 H = normalize(normalize(uSunDir) + V);
    float spec = pow(max(dot(N, H), 0.0), 140.0) * 1.8;
    float broadSpec = pow(max(dot(N, H), 0.0), 22.0) * 0.22;
    col += uSunColor * (spec + broadSpec);

    // Subtle crest foam highlights
    float crest = smoothstep(0.68, 0.95, (w1 + w2 * 0.6 + w3 * 0.4) * 0.55 + 0.45);
    col = mix(col, vec3(0.92, 0.98, 1.0), crest * 0.22);

    // Exponential squared fog matching scene fog
    float camDist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, uOpacity);
  }
`;

export function createWaterSurface(
  mapId: MapId,
  yLevel: number,
  fogColorHex: string,
  fogDensity: number,
  sunDir: THREE.Vector3,
): WaterSurfaceHandle {
  const geo = new THREE.PlaneGeometry(1100, 1100, 56, 56);
  geo.rotateX(-Math.PI / 2);

  const deep =
    mapId === 'frozen'
      ? '#0c4a6e'
      : mapId === 'urban'
        ? '#0f2942'
        : mapId === 'sky'
          ? '#c7d2fe'
          : '#035388';
  const shallow =
    mapId === 'frozen'
      ? '#38bdf8'
      : mapId === 'urban'
        ? '#1e4e68'
        : mapId === 'sky'
          ? '#e0e7ff'
          : '#0ea5e9';
  const skyRef =
    mapId === 'urban'
      ? '#fdba74'
      : mapId === 'sky'
        ? '#f5d0fe'
        : '#93c5fd';
  const sunCol = mapId === 'urban' ? '#fde047' : '#fffbeb';

  const uniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color(deep) },
    uShallowColor: { value: new THREE.Color(shallow) },
    uSkyReflect: { value: new THREE.Color(skyRef) },
    uSunColor: { value: new THREE.Color(sunCol) },
    uSunDir: { value: sunDir.clone().normalize() },
    uFogColor: { value: new THREE.Color(fogColorHex) },
    uFogDensity: { value: fogDensity },
    uOpacity: { value: mapId === 'sky' ? 0.96 : 0.92 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = yLevel;

  return {
    mesh,
    update: (time: number) => {
      uniforms.uTime.value = time;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
