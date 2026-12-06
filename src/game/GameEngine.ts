import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from '../audio/soundEngine';
import { BIRD_BY_ID, BIRDS, BOT_NAMES, FUNNY_NOTIFICATIONS } from '../data/birds';
import { MAP_BY_ID } from '../data/maps';
import {
  AIPersonality,
  AttackType,
  BirdId,
  DamageNumberEvent,
  GameModeId,
  GamePhase,
  GameSettings,
  KillFeedEntry,
  MapId,
  MatchHUDState,
  MatchResult,
  MinimapEntity,
  PlayerProfile,
  ScoreboardRow,
  Team,
} from '../types/game';
import { animateBirdRig, BirdRig, createBirdRig } from '../three/birdModels';
import {
  createSkyDome,
  createWaterSurface,
  SkyDomeHandle,
  WaterSurfaceHandle,
} from '../three/atmosphere';
import { BuiltMap, buildMapScene } from '../three/mapBuilder';
import { ParticlePool } from '../three/particlePool';
import { WingTrailSystem } from '../three/wingTrail';
import { computeBotDecision } from './aiController';
import {
  applyBirdRoyaleSurvivorBonus,
  computeAttackDamage,
  computePlayerVerticalInput,
  computeVerticalTargetVelocity,
  deriveBirdPhysics,
  evaluateModeOutcome,
  MAX_FLIGHT_ALTITUDE,
} from './rules';

export interface MobileInputState {
  moveX: number; // -1..1 turn
  moveY: number; // -1..1 forward/back
  altitude: number; // -1..1 up/down
  cameraDeltaYaw: number;
  cameraDeltaPitch: number;
  boost: boolean;
  dive: boolean;
  ascend?: boolean;
}

interface BirdActor {
  id: string;
  name: string;
  birdId: BirdId;
  team: Team;
  isPlayer: boolean;
  personality: AIPersonality;
  rig: BirdRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  pitch: number;
  bank: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  isGrounded: boolean;
  isDiving: boolean;
  isBoosting: boolean;
  alive: boolean;
  respawnTimer: number;
  koTimer: number;
  hasEnemyEgg: boolean;
  flapPhase: number;
  attackCooldown: number;
  attackAnimTimer: number;
  abilityCooldown: number;
  hurtFlashTimer: number;
  invulnTimer: number;
  redFuryTimer: number;
  shadowFlightTimer: number;
  nightVisionTimer: number;
  iceSlideTimer: number;
  confusedTimer: number;
  emoteSpinTimer: number;
  kills: number;
  deaths: number;
  captures: number;
  score: number;
  raceLap: number;
  raceCheckpoint: number;
  raceFinished: boolean;
  raceFinishTime: number;
}

interface PickupItem {
  id: string;
  type: 'health' | 'stamina' | 'power';
  pos: THREE.Vector3;
  mesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _tipL = new THREE.Vector3();
const _tipR = new THREE.Vector3();
const _trailUp = new THREE.Vector3(0, 1, 0);

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private playerAbilityLight!: THREE.PointLight;
  private blueEggLight!: THREE.PointLight;
  private redEggLight!: THREE.PointLight;
  private skyDome: SkyDomeHandle | null = null;
  private waterSurface: WaterSurfaceHandle | null = null;
  private wingTrails!: WingTrailSystem;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private particlePool!: ParticlePool;

  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsed = 0;
  private hitstopTimer = 0;
  private cameraTrauma = 0;

  // Engine visual mode
  private phase: GamePhase = 'title';
  private previewActive = false;
  private previewYaw = 0.4;
  private previewRig: BirdRig | null = null;
  private previewPedestal: THREE.Group | null = null;

  // World & Match state
  private currentMapId: MapId = 'sky';
  private currentModeId: GameModeId = 'capture_egg';
  private builtMap: BuiltMap | null = null;
  private actors: BirdActor[] = [];
  private pickups: PickupItem[] = [];
  private checkpointMeshes: THREE.Mesh[] = [];
  private windRings: THREE.Mesh[] = [];
  private blueEggMesh!: THREE.Mesh;
  private redEggMesh!: THREE.Mesh;
  private centerNestMesh!: THREE.Mesh;
  private safeZoneRing!: THREE.Mesh;
  private safeZoneRadius = 150;

  private blueEggPos = new THREE.Vector3();
  private redEggPos = new THREE.Vector3();
  private blueEggState: 'at_base' | 'carried' | 'dropped' = 'at_base';
  private redEggState: 'at_base' | 'carried' | 'dropped' = 'at_base';
  private blueScore = 0;
  private redScore = 0;
  private scoreLimit = 3;
  private matchTimeRemaining = 210;
  private matchDurationElapsed = 0;
  private nestHp = 500;
  private nestMaxHp = 500;
  private waveNumber = 1;
  private waveTimer = 0;
  private nextEventTimer = 28;

  private killFeed: KillFeedEntry[] = [];
  private damageNumbers: DamageNumberEvent[] = [];
  private announcementText: string | null = null;
  private announcementTimer = 0;
  private activeEmoteText: string | null = null;
  private activeEmoteTimer = 0;
  private lockedTargetId: string | null = null;

  // Input state
  private keys = new Set<string>();
  private mouseLeftJustPressed = false;
  private mouseRightHeld = false;
  private camYawOffset = 0;
  private camPitchOffset = 0.22;
  private touchCamCooldown = 0;
  private pointerLocked = false;
  private mobileInput: MobileInputState = {
    moveX: 0,
    moveY: 0,
    altitude: 0,
    cameraDeltaYaw: 0,
    cameraDeltaPitch: 0,
    boost: false,
    dive: false,
    ascend: false,
  };
  private mobileAttackQueued = false;
  private mobileAbilityQueued = false;
  private mobileInteractQueued = false;
  private mobileLandQueued = false;

  // Callbacks & Settings
  private settings: GameSettings;
  private onHudUpdate: (hud: MatchHUDState) => void;
  private onMatchEnd: (result: MatchResult) => void;
  private onPauseToggle: () => void;
  private onScoreboardToggle: (open: boolean) => void;
  private hudThrottleTimer = 0;

  constructor(
    container: HTMLElement,
    initialProfile: PlayerProfile,
    callbacks: {
      onHudUpdate: (hud: MatchHUDState) => void;
      onMatchEnd: (result: MatchResult) => void;
      onPauseToggle: () => void;
      onScoreboardToggle: (open: boolean) => void;
    },
  ) {
    this.container = container;
    this.settings = { ...initialProfile.settings };
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onMatchEnd = callbacks.onMatchEnd;
    this.onPauseToggle = callbacks.onPauseToggle;
    this.onScoreboardToggle = callbacks.onScoreboardToggle;

    this.initRendererAndScene();
    this.bindEvents();
    this.setupTitleShowcase(initialProfile);
    this.startLoop();
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    this.applyQualitySettings();

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.35;
    pmrem.dispose();

    const aspect = (this.container.clientWidth || window.innerWidth) / (this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, aspect, 0.3, 950);
    this.camera.position.set(0, 32, 68);

    // Rich outdoor lighting + dynamic local lights
    this.hemiLight = new THREE.HemisphereLight('#93c5fd', '#2d4a16', 0.58);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff5d6', 2.35);
    this.sunLight.position.set(78, 95, -95);
    this.sunLight.castShadow = !this.isSoftwareGl && this.settings.shadowsEnabled;
    const shadowRes = !this.isSoftwareGl && this.settings.graphicsQuality === 'high' ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    const d = 82;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.playerAbilityLight = new THREE.PointLight('#22c55e', 0, 26, 1.5);
    this.blueEggLight = new THREE.PointLight('#38bdf8', 0, 22, 1.4);
    this.redEggLight = new THREE.PointLight('#f43f5e', 0, 22, 1.4);
    this.scene.add(this.playerAbilityLight, this.blueEggLight, this.redEggLight);

    // Pooled particles & aerodynamic wingtip ribbons
    this.particlePool = new ParticlePool(this.isSoftwareGl ? 160 : 280);
    this.scene.add(this.particlePool.mesh);
    this.wingTrails = new WingTrailSystem();
    this.scene.add(this.wingTrails.group);

    // Shared Objective Meshes
    const eggGeo = new THREE.SphereGeometry(0.95, 16, 12);
    eggGeo.scale(0.82, 1.2, 0.82);
    this.blueEggMesh = new THREE.Mesh(
      eggGeo,
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.15,
      }),
    );
    this.redEggMesh = new THREE.Mesh(
      eggGeo,
      new THREE.MeshStandardMaterial({
        color: '#fb7185',
        emissive: '#e11d48',
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.15,
      }),
    );
    this.centerNestMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 16, 12),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#eab308',
        emissiveIntensity: 0.65,
        roughness: 0.25,
      }),
    );
    this.safeZoneRing = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 28, 36, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.scene.add(this.blueEggMesh, this.redEggMesh, this.centerNestMesh, this.safeZoneRing);
  }

  private applyQualitySettings(): void {
    const scale = this.settings.resolutionScale;
    const baseRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(Math.max(0.65, baseRatio * scale));
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && this.settings.shadowsEnabled && this.settings.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (this.sunLight) {
      this.sunLight.castShadow = this.renderer.shadowMap.enabled;
    }
    if (this.camera) {
      this.camera.fov = this.settings.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  public updateSettings(newSettings: GameSettings): void {
    this.settings = { ...newSettings };
    this.applyQualitySettings();
    soundEngine.setVolumes(this.settings.soundVolume, this.settings.musicVolume);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.mouseRightHeld = false;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.mouseRightHeld = false;
    }
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;

    if (e.code === 'Tab' && this.phase === 'playing') {
      e.preventDefault();
      this.onScoreboardToggle(true);
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && (this.phase === 'playing' || this.phase === 'paused')) {
      e.preventDefault();
      this.onPauseToggle();
      return;
    }

    this.keys.add(e.code);

    if (this.phase === 'playing') {
      if (e.code === 'KeyQ') this.mobileAbilityQueued = true;
      if (e.code === 'KeyE') this.mobileInteractQueued = true;
      if (e.code === 'KeyF') this.mobileLandQueued = true;
      if (e.code === 'Digit1' || e.code === 'KeyG') this.triggerPlayerEmote();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Tab' && this.phase === 'playing') {
      this.onScoreboardToggle(false);
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    soundEngine.unlock();
    if (e.button === 0) {
      this.mouseLeftJustPressed = true;
    } else if (e.button === 2) {
      this.mouseRightHeld = true;
      this.acquireTargetLock();
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      this.mouseRightHeld = false;
      this.lockedTargetId = null;
    }
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    if (this.pointerLocked || (e.buttons & 1) === 1 || (e.buttons & 2) === 2) {
      const sens = 0.0028 * this.settings.mouseSensitivity * this.settings.cameraSensitivity;
      this.camYawOffset -= e.movementX * sens;
      this.camPitchOffset = THREE.MathUtils.clamp(
        this.camPitchOffset + e.movementY * sens * 0.7,
        -0.35,
        0.75,
      );
    }
  };

  // Public Triggers for Mobile & UI
  public setMobileInput(input: Partial<MobileInputState>): void {
    const { cameraDeltaYaw, cameraDeltaPitch, ...rest } = input;
    Object.assign(this.mobileInput, rest);
    if (typeof cameraDeltaYaw === 'number') {
      this.mobileInput.cameraDeltaYaw += cameraDeltaYaw;
    }
    if (typeof cameraDeltaPitch === 'number') {
      this.mobileInput.cameraDeltaPitch += cameraDeltaPitch;
    }
  }

  public triggerMobileAttack(): void {
    this.mobileAttackQueued = true;
  }

  public triggerMobileAbility(): void {
    this.mobileAbilityQueued = true;
  }

  public triggerMobileInteract(): void {
    this.mobileInteractQueued = true;
  }

  public triggerMobileLand(): void {
    this.mobileLandQueued = true;
  }

  public triggerPlayerEmote(): void {
    const player = this.actors.find((a) => a.isPlayer);
    if (!player || !player.alive) return;
    player.emoteSpinTimer = 0.75;
    soundEngine.playBirdCry(player.birdId);
    this.activeEmoteText = 'Победный клич!';
    this.activeEmoteTimer = 2.0;
    this.particlePool.spawnBurst(player.pos, 10, '#facc15', 7, 0.9, 5);
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase !== 'playing' && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    if (phase === 'paused' || phase === 'gameover' || phase === 'title') {
      this.keys.clear();
      this.mobileInput = {
        moveX: 0,
        moveY: 0,
        altitude: 0,
        cameraDeltaYaw: 0,
        cameraDeltaPitch: 0,
        boost: false,
        dive: false,
        ascend: false,
      };
      soundEngine.stopAmbientFlight();
    } else if (phase === 'playing') {
      soundEngine.startAmbientFlight();
    }
  }

  public setBirdPreview(active: boolean, profile: PlayerProfile): void {
    this.previewActive = active;
    if (this.previewRig) {
      this.scene.remove(this.previewRig.root);
      this.previewRig.dispose();
      this.previewRig = null;
    }
    if (this.previewPedestal) {
      this.scene.remove(this.previewPedestal);
      this.previewPedestal = null;
    }

    if (active) {
      this.previewRig = createBirdRig({
        birdId: profile.selectedBird,
        skinId: profile.equippedSkin,
        hatId: profile.equippedHat,
        glassesId: profile.equippedGlasses,
        accessoryId: profile.equippedAccessory,
      });
      this.previewRig.root.position.set(0, 64, 0);
      this.previewRig.root.scale.multiplyScalar(1.6);
      this.scene.add(this.previewRig.root);

      // Pedestal disc
      const ped = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 3.0, 0.6, 20),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.5 }),
      );
      base.position.set(0, 62.7, 0);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.65, 0.08, 8, 28),
        new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          emissive: '#f59e0b',
          emissiveIntensity: 0.7,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 63.0, 0);
      ped.add(base, ring);
      this.previewPedestal = ped;
      this.scene.add(ped);
    }
  }

  public rotatePreview(deltaX: number): void {
    this.previewYaw += deltaX * 0.012;
  }

  private clearWorld(): void {
    this.wingTrails.clearAll();
    this.playerAbilityLight.intensity = 0;
    this.blueEggLight.intensity = 0;
    this.redEggLight.intensity = 0;

    if (this.skyDome) {
      this.scene.remove(this.skyDome.mesh);
      this.skyDome.dispose();
      this.skyDome = null;
    }
    if (this.waterSurface) {
      this.scene.remove(this.waterSurface.mesh);
      this.waterSurface.dispose();
      this.waterSurface = null;
    }

    for (const actor of this.actors) {
      this.scene.remove(actor.rig.root);
      actor.rig.dispose();
    }
    this.actors = [];

    for (const p of this.pickups) {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    this.pickups = [];

    for (const cp of this.checkpointMeshes) {
      this.scene.remove(cp);
      cp.geometry.dispose();
      (cp.material as THREE.Material).dispose();
    }
    this.checkpointMeshes = [];

    for (const wr of this.windRings) {
      this.scene.remove(wr);
      wr.geometry.dispose();
      (wr.material as THREE.Material).dispose();
    }
    this.windRings = [];

    if (this.builtMap) {
      this.scene.remove(this.builtMap.group);
      this.builtMap.dispose();
      this.builtMap = null;
    }
  }

  private loadMapAtmosphere(mapId: MapId): void {
    const def = MAP_BY_ID[mapId] ?? MAP_BY_ID.sky;
    this.scene.background = new THREE.Color(def.skyBottomColor);
    this.scene.fog = new THREE.FogExp2(def.fogColor, def.fogDensity);
    this.sunLight.color.set(def.sunColor);

    this.skyDome = createSkyDome(mapId);
    this.scene.add(this.skyDome.mesh);
    this.sunLight.position.copy(this.skyDome.sunDir).multiplyScalar(140);
    this.sunLight.target.position.set(0, 0, 0);

    this.hemiLight.color.set(def.skyBottomColor);
    this.hemiLight.groundColor.set(
      mapId === 'frozen' ? '#1e293b' : mapId === 'urban' ? '#2c1926' : '#1f3610',
    );
    this.hemiLight.intensity = mapId === 'urban' ? 0.52 : 0.6;

    const waterY =
      mapId === 'jungle'
        ? -1.4
        : mapId === 'urban'
          ? -2.2
          : mapId === 'frozen'
            ? -2.0
            : -18.0;
    this.waterSurface = createWaterSurface(
      mapId,
      waterY,
      def.fogColor,
      def.fogDensity,
      this.skyDome.sunDir,
    );
    this.scene.add(this.waterSurface.mesh);

    this.builtMap = buildMapScene(
      mapId,
      this.renderer.capabilities.getMaxAnisotropy(),
      this.settings.graphicsQuality,
    );
    this.scene.add(this.builtMap.group);
  }

  public setupTitleShowcase(profile: PlayerProfile): void {
    this.clearWorld();
    this.currentMapId = 'sky';
    this.phase = 'title';
    this.loadMapAtmosphere('sky');
    this.blueEggMesh.visible = false;
    this.redEggMesh.visible = false;
    this.centerNestMesh.visible = false;
    this.safeZoneRing.visible = false;

    // Spawn 8 scenic soaring birds over the sky islands
    const showcaseIds: BirdId[] = [
      profile.selectedBird,
      'eagle',
      'hummingbird',
      'parrot',
      'seagull',
      'cardinal',
      'crow',
      'owl',
    ];
    showcaseIds.forEach((bId, idx) => {
      const def = BIRD_BY_ID[bId] ?? BIRD_BY_ID.eagle;
      const rig = createBirdRig({ birdId: bId });
      const angle = (idx / showcaseIds.length) * Math.PI * 2;
      const radius = 36 + (idx % 3) * 18;
      const pos = new THREE.Vector3(Math.cos(angle) * radius, 26 + (idx % 4) * 5, Math.sin(angle) * radius);
      rig.root.position.copy(pos);
      this.scene.add(rig.root);
      const id = `showcase_${idx}`;
      this.wingTrails.registerBird(id, 2);

      const phys = deriveBirdPhysics(def.stats);
      this.actors.push({
        id,
        name: def.name,
        birdId: bId,
        team: idx % 2 === 0 ? 'blue' : 'red',
        isPlayer: false,
        personality: 'SCOUT',
        rig,
        pos,
        vel: new THREE.Vector3(0, 0, phys.baseSpeed),
        yaw: angle + Math.PI * 0.5,
        pitch: 0,
        bank: 0.25,
        hp: phys.maxHp,
        maxHp: phys.maxHp,
        stamina: phys.maxStamina,
        maxStamina: phys.maxStamina,
        isGrounded: false,
        isDiving: false,
        isBoosting: false,
        alive: true,
        respawnTimer: 0,
        koTimer: 0,
        hasEnemyEgg: false,
        flapPhase: idx * 1.1,
        attackCooldown: 0,
        attackAnimTimer: 0,
        abilityCooldown: 0,
        hurtFlashTimer: 0,
        invulnTimer: 0,
        redFuryTimer: 0,
        shadowFlightTimer: 0,
        nightVisionTimer: 0,
        iceSlideTimer: 0,
        confusedTimer: 0,
        emoteSpinTimer: 0,
        kills: 0,
        deaths: 0,
        captures: 0,
        score: 0,
        raceLap: 1,
        raceCheckpoint: 0,
        raceFinished: false,
        raceFinishTime: 0,
      });
    });

    this.camera.position.set(104, 40, 0);
    this.camera.lookAt(0, 14, 0);
    this.skyDome?.update(this.camera.position, this.elapsed);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.renderer.render(this.scene, this.camera);
  }

  public startMatch(params: {
    mode: GameModeId;
    map: MapId;
    profile: PlayerProfile;
  }): void {
    const { mode, map, profile } = params;
    this.clearWorld();
    this.previewActive = false;
    if (this.previewRig) {
      this.scene.remove(this.previewRig.root);
      this.previewRig.dispose();
      this.previewRig = null;
    }
    if (this.previewPedestal) {
      this.scene.remove(this.previewPedestal);
      this.previewPedestal = null;
    }

    this.currentMapId = map;
    this.currentModeId = mode;
    this.loadMapAtmosphere(map);
    const built = this.builtMap!;

    // Reset match counters
    this.blueScore = 0;
    this.redScore = 0;
    this.matchDurationElapsed = 0;
    this.killFeed = [];
    this.damageNumbers = [];
    this.announcementText = null;
    this.announcementTimer = 0;
    this.lockedTargetId = null;
    this.camYawOffset = 0;
    this.camPitchOffset = 0.22;
    this.touchCamCooldown = 0;
    this.mobileInput = {
      moveX: 0,
      moveY: 0,
      altitude: 0,
      cameraDeltaYaw: 0,
      cameraDeltaPitch: 0,
      boost: false,
      dive: false,
      ascend: false,
    };
    this.safeZoneRadius = 150;
    this.nestHp = 500;
    this.nestMaxHp = 500;
    this.waveNumber = 1;
    this.waveTimer = 42;

    if (mode === 'capture_egg') {
      this.scoreLimit = 3;
      this.matchTimeRemaining = 210;
    } else if (mode === 'team_deathmatch') {
      this.scoreLimit = 15;
      this.matchTimeRemaining = 180;
    } else if (mode === 'bird_royale') {
      this.scoreLimit = 1;
      this.matchTimeRemaining = 210;
    } else if (mode === 'nest_defense') {
      this.scoreLimit = 4;
      this.matchTimeRemaining = 180;
    } else {
      this.scoreLimit = 2;
      this.matchTimeRemaining = 180;
    }

    // Egg setup
    this.blueEggPos.copy(built.blueNestPos).add(new THREE.Vector3(0, 1.4, 0));
    this.redEggPos.copy(built.redNestPos).add(new THREE.Vector3(0, 1.4, 0));
    this.blueEggState = 'at_base';
    this.redEggState = 'at_base';
    this.blueEggMesh.visible = mode === 'capture_egg';
    this.redEggMesh.visible = mode === 'capture_egg';
    this.blueEggMesh.position.copy(this.blueEggPos);
    this.redEggMesh.position.copy(this.redEggPos);
    this.blueEggLight.intensity = mode === 'capture_egg' ? 2.8 : 0;
    this.redEggLight.intensity = mode === 'capture_egg' ? 2.8 : 0;
    this.blueEggLight.position.copy(this.blueEggPos).add(new THREE.Vector3(0, 1.5, 0));
    this.redEggLight.position.copy(this.redEggPos).add(new THREE.Vector3(0, 1.5, 0));

    this.centerNestMesh.visible = mode === 'nest_defense';
    this.centerNestMesh.position.copy(built.centerNestPos).add(new THREE.Vector3(0, 2.0, 0));

    this.safeZoneRing.visible = mode === 'bird_royale';
    this.safeZoneRing.scale.set(this.safeZoneRadius, 1, this.safeZoneRadius);
    this.safeZoneRing.position.set(0, 14, 0);

    // Flight Race Checkpoints
    if (mode === 'flight_race') {
      const cpGeo = new THREE.TorusGeometry(5.5, 0.45, 8, 24);
      built.checkpoints.forEach((cp, idx) => {
        const mat = new THREE.MeshStandardMaterial({
          color: idx === 0 ? '#22c55e' : '#38bdf8',
          emissive: idx === 0 ? '#22c55e' : '#0ea5e9',
          emissiveIntensity: 0.75,
        });
        const ring = new THREE.Mesh(cpGeo, mat);
        ring.position.copy(cp);
        const next = built.checkpoints[(idx + 1) % built.checkpoints.length];
        ring.lookAt(next);
        this.scene.add(ring);
        this.checkpointMeshes.push(ring);
      });

      const windGeo = new THREE.TorusGeometry(4.2, 0.25, 6, 18);
      built.windBoosts.forEach((wz) => {
        const mat = new THREE.MeshBasicMaterial({
          color: '#facc15',
          transparent: true,
          opacity: 0.7,
        });
        const ring = new THREE.Mesh(windGeo, mat);
        ring.position.copy(wz.position);
        ring.lookAt(wz.position.clone().add(wz.direction));
        this.scene.add(ring);
        this.windRings.push(ring);
      });
    }

    // Pickups (for Bird Royale, TDM, Capture the Egg)
    const pickupTypes: ('health' | 'stamina' | 'power')[] = ['health', 'stamina', 'power'];
    const orbGeo = new THREE.OctahedronGeometry(1.1, 0);
    built.pickupSpawns.forEach((pos, idx) => {
      const pType = pickupTypes[idx % pickupTypes.length];
      const color = pType === 'health' ? '#22c55e' : pType === 'stamina' ? '#38bdf8' : '#f59e0b';
      const mesh = new THREE.Mesh(
        orbGeo,
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.65,
          roughness: 0.2,
        }),
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.pickups.push({
        id: `pickup_${idx}`,
        type: pType,
        pos: pos.clone(),
        mesh,
        active: true,
        respawnTimer: 0,
      });
    });

    // Spawn Player + AI Bots
    const totalBots = mode === 'flight_race' ? 7 : mode === 'nest_defense' ? 8 : 9;
    const personalities: AIPersonality[] = ['AGGRESSIVE', 'DEFENSIVE', 'SCOUT', 'SUPPORT'];

    const spawnActor = (
      id: string,
      name: string,
      birdId: BirdId,
      team: Team,
      isPlayer: boolean,
      personality: AIPersonality,
      idx: number,
    ) => {
      const def = BIRD_BY_ID[birdId] ?? BIRD_BY_ID.eagle;
      const phys = deriveBirdPhysics(def.stats);
      const rig = createBirdRig({
        birdId,
        team: mode === 'bird_royale' || mode === 'flight_race' ? undefined : team,
        skinId: isPlayer ? profile.equippedSkin : null,
        hatId: isPlayer ? profile.equippedHat : null,
        glassesId: isPlayer ? profile.equippedGlasses : null,
        accessoryId: isPlayer ? profile.equippedAccessory : null,
      });

      const spawnPos = this.getSpawnPosition(mode, team, idx);
      const spawnYaw =
        mode === 'flight_race'
          ? Math.atan2(
              built.checkpoints[0].x - spawnPos.x,
              built.checkpoints[0].z - spawnPos.z,
            )
          : team === 'blue'
            ? Math.PI * 0.5
            : team === 'red'
              ? -Math.PI * 0.5
              : (idx / (totalBots + 1)) * Math.PI * 2;

      rig.root.position.copy(spawnPos);
      rig.root.rotation.y = spawnYaw;
      this.scene.add(rig.root);
      this.wingTrails.registerBird(id, 2);

      this.actors.push({
        id,
        name,
        birdId,
        team,
        isPlayer,
        personality,
        rig,
        pos: spawnPos,
        vel: new THREE.Vector3(Math.sin(spawnYaw) * phys.baseSpeed * 0.7, 0, Math.cos(spawnYaw) * phys.baseSpeed * 0.7),
        yaw: spawnYaw,
        pitch: 0,
        bank: 0,
        hp: phys.maxHp,
        maxHp: phys.maxHp,
        stamina: phys.maxStamina,
        maxStamina: phys.maxStamina,
        isGrounded: false,
        isDiving: false,
        isBoosting: false,
        alive: true,
        respawnTimer: 0,
        koTimer: 0,
        hasEnemyEgg: false,
        flapPhase: idx * 0.8,
        attackCooldown: 0,
        attackAnimTimer: 0,
        abilityCooldown: 0,
        hurtFlashTimer: 0,
        invulnTimer: isPlayer ? 1.5 : 0.4,
        redFuryTimer: 0,
        shadowFlightTimer: 0,
        nightVisionTimer: 0,
        iceSlideTimer: 0,
        confusedTimer: 0,
        emoteSpinTimer: 0,
        kills: 0,
        deaths: 0,
        captures: 0,
        score: 0,
        raceLap: 1,
        raceCheckpoint: 0,
        raceFinished: false,
        raceFinishTime: 0,
      });
    };

    // Player is always Blue team (or neutral in Royale/Race)
    const playerTeam: Team = mode === 'bird_royale' || mode === 'flight_race' ? 'neutral' : 'blue';
    spawnActor('player', profile.nickname, profile.selectedBird, playerTeam, true, 'AGGRESSIVE', 0);

    for (let i = 0; i < totalBots; i++) {
      const botBird = BIRDS[(i * 3 + 1) % BIRDS.length].id;
      const botName = BOT_NAMES[i % BOT_NAMES.length];
      let team: Team = 'neutral';
      if (mode === 'capture_egg' || mode === 'team_deathmatch') {
        team = i < 4 ? 'blue' : 'red';
      } else if (mode === 'nest_defense') {
        team = i < 3 ? 'blue' : 'red';
      }
      spawnActor(
        `bot_${i}`,
        botName,
        botBird,
        team,
        false,
        personalities[i % personalities.length],
        i + 1,
      );
    }

    // Position camera right behind player facing clear arena
    const player = this.actors[0];
    this.camera.position.set(
      player.pos.x - Math.sin(player.yaw) * 11.8,
      player.pos.y + 4.4,
      player.pos.z - Math.cos(player.yaw) * 11.8,
    );
    this.camera.lookAt(player.pos);
    this.skyDome?.update(this.camera.position, this.elapsed);

    this.phase = 'playing';
    this.pushAnnouncement(
      mode === 'capture_egg'
        ? 'ЗАХВАТ ЯЙЦА: КРАСНОЕ ЯЙЦО ЖДЁТ!'
        : mode === 'bird_royale'
          ? 'КОРОЛЕВСКАЯ БИТВА: ОСТАНЬТЕСЬ ПОСЛЕДНЕЙ ПТИЦЕЙ!'
          : mode === 'flight_race'
            ? 'МАРШ! ПРОЛЕТИТЕ ЧЕРЕЗ ЗЕЛЁНЫЕ КОЛЬЦА!'
            : mode === 'nest_defense'
              ? 'ЗАЩИТИТЕ ЗОЛОТОЕ ГНЕЗДО В ЦЕНТРЕ!'
              : 'КОМАНДНЫЙ БОЙ НАЧАЛСЯ!',
    );

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    soundEngine.startAmbientFlight();
    this.emitHud();
  }

  private getSpawnPosition(mode: GameModeId, team: Team, idx: number): THREE.Vector3 {
    const built = this.builtMap!;
    if (mode === 'flight_race') {
      const cpLast = built.checkpoints[built.checkpoints.length - 1];
      const offsetAngle = (idx / 8) * Math.PI * 2;
      return new THREE.Vector3(
        cpLast.x + Math.cos(offsetAngle) * 5,
        cpLast.y + (idx % 2) * 2,
        cpLast.z + Math.sin(offsetAngle) * 5,
      );
    }
    if (mode === 'bird_royale') {
      const a = (idx / 10) * Math.PI * 2;
      const r = 92;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      return new THREE.Vector3(x, built.groundHeightAt(x, z) + 16, z);
    }
    if (mode === 'nest_defense') {
      if (team === 'blue') {
        const a = (idx / 4) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a) * 16, built.centerNestPos.y + 12, Math.sin(a) * 16);
      }
      const a = (idx / 6) * Math.PI * 2;
      const x = Math.cos(a) * 96;
      const z = Math.sin(a) * 96;
      return new THREE.Vector3(x, built.groundHeightAt(x, z) + 18, z);
    }
    const base = team === 'blue' ? built.blueNestPos : built.redNestPos;
    const spreadZ = ((idx % 5) - 2) * 5.5;
    const offsetX = team === 'blue' ? 9 : -9;
    return new THREE.Vector3(base.x + offsetX, base.y + 11, base.z + spreadZ);
  }

  private pushAnnouncement(text: string): void {
    this.announcementText = text;
    this.announcementTimer = 3.2;
  }

  private acquireTargetLock(): void {
    const player = this.actors.find((a) => a.isPlayer);
    if (!player || !player.alive) return;
    let bestId: string | null = null;
    let bestScore = Infinity;
    const maxRange = player.nightVisionTimer > 0 ? 75 : 48;

    for (const other of this.actors) {
      if (!other.alive || other.isPlayer) continue;
      if (
        this.currentModeId !== 'bird_royale' &&
        this.currentModeId !== 'flight_race' &&
        other.team === player.team
      ) {
        continue;
      }
      if (other.shadowFlightTimer > 0) continue;
      const dist = player.pos.distanceTo(other.pos);
      if (dist < maxRange && dist < bestScore) {
        bestScore = dist;
        bestId = other.id;
      }
    }
    this.lockedTargetId = bestId;
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    // Preview Bird Turntable
    if (this.previewActive && this.previewRig) {
      this.previewRig.root.rotation.y = this.previewYaw + Math.sin(this.elapsed * 0.5) * 0.12;
      animateBirdRig(this.previewRig, {
        time: this.elapsed,
        speed: 14,
        isGrounded: false,
        isDiving: false,
        flapPhase: this.elapsed * 7.5,
        pitch: 0.05,
        bank: 0,
        attackAnimTimer: 0,
        hurtFlashTimer: 0,
        emoteSpinTimer: 0,
      });
      this.camera.position.set(0, 65.4, 7.2);
      this.camera.lookAt(0, 64.2, 0);
      this.skyDome?.update(this.camera.position, this.elapsed);
      this.waterSurface?.update(this.elapsed);
      return;
    }

    // Title Live World Camera Tour
    if (this.phase === 'title') {
      this.updateTitleShowcase(dt);
      return;
    }

    if (this.phase !== 'playing') return;

    // Update hitstop & camera trauma in real dt
    if (this.cameraTrauma > 0) {
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
    }
    this.particlePool.update(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    this.matchDurationElapsed += dt;
    this.matchTimeRemaining = Math.max(0, this.matchTimeRemaining - dt);

    if (this.announcementTimer > 0) {
      this.announcementTimer -= dt;
      if (this.announcementTimer <= 0) this.announcementText = null;
    }
    if (this.activeEmoteTimer > 0) {
      this.activeEmoteTimer -= dt;
      if (this.activeEmoteTimer <= 0) this.activeEmoteText = null;
    }

    // Expire floating damage numbers
    const nowMs = performance.now();
    this.damageNumbers = this.damageNumbers.filter((d) => nowMs - d.createdAt < 850);

    // Ambient cloud & floating crystal drift
    if (this.builtMap) {
      for (let i = 0; i < this.builtMap.ambientMeshes.length; i++) {
        const m = this.builtMap.ambientMeshes[i];
        m.position.x += Math.sin(this.elapsed * 0.15 + i) * dt * 0.6;
      }
    }

    // Mode timers (Bird Royale storm, Nest Defense waves, random funny events)
    this.updateModeDynamics(dt);

    // Update Pickups
    for (const p of this.pickups) {
      if (!p.active) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.mesh.visible = true;
        }
      } else {
        p.mesh.rotation.y += dt * 2.4;
        p.mesh.position.y = p.pos.y + Math.sin(this.elapsed * 3 + p.pos.x) * 0.45;
      }
    }

    // Update Actors (Player + Bots)
    for (const actor of this.actors) {
      this.updateActor(actor, dt);
    }

    // Capture the Egg carry & drop logic + dynamic egg glow lights
    if (this.currentModeId === 'capture_egg') {
      this.updateCaptureTheEgg();
      const blueCarrier = this.actors.find((a) => a.alive && a.team === 'red' && a.hasEnemyEgg);
      const redCarrier = this.actors.find((a) => a.alive && a.team === 'blue' && a.hasEnemyEgg);
      this.blueEggLight.position
        .copy(blueCarrier ? blueCarrier.pos : this.blueEggPos)
        .add(new THREE.Vector3(0, 1.5, 0));
      this.redEggLight.position
        .copy(redCarrier ? redCarrier.pos : this.redEggPos)
        .add(new THREE.Vector3(0, 1.5, 0));
    }

    // Update Camera, SkyDome & Ocean Shader
    this.updateCamera(dt);

    // Check Win / Loss conditions
    const player = this.actors.find((a) => a.isPlayer);
    const aliveCount = this.actors.filter((a) => a.alive).length;
    const playerRank = this.computeRaceRank(player);
    const outcome = evaluateModeOutcome({
      mode: this.currentModeId,
      blueScore: this.blueScore,
      redScore: this.redScore,
      scoreLimit: this.scoreLimit,
      timeRemainingSec: this.matchTimeRemaining,
      playerAlive: player ? player.alive : false,
      aliveCount,
      nestHp: this.nestHp,
      waveNumber: this.waveNumber,
      playerRaceFinished: player ? player.raceFinished : false,
      playerRacePosition: playerRank,
    });

    if (outcome.finished) {
      this.finishMatch(outcome.victory, outcome.headline);
      return;
    }

    // Throttled HUD updates (10 Hz)
    this.hudThrottleTimer += dt;
    if (this.hudThrottleTimer >= 0.1) {
      this.hudThrottleTimer = 0;
      this.emitHud();
    }
  }

  private updateTitleShowcase(dt: number): void {
    const camAngle = this.elapsed * 0.1;
    this.camera.position.set(
      Math.cos(camAngle) * 104,
      40 + Math.sin(this.elapsed * 0.25) * 5,
      Math.sin(camAngle) * 104,
    );
    this.camera.lookAt(0, 14, 0);
    this.skyDome?.update(this.camera.position, this.elapsed);
    this.waterSurface?.update(this.elapsed);

    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      a.yaw += dt * (0.34 + (i % 3) * 0.1);
      const speed = 19 + (i % 3) * 4;
      a.pos.x += Math.sin(a.yaw) * speed * dt;
      a.pos.z += Math.cos(a.yaw) * speed * dt;
      a.pos.y = 24 + Math.sin(this.elapsed * 0.9 + i) * 5;
      a.flapPhase += dt * (8 + (i % 3) * 2);
      a.rig.root.position.copy(a.pos);
      a.rig.root.rotation.y = a.yaw;
      animateBirdRig(a.rig, {
        time: this.elapsed,
        speed,
        isGrounded: false,
        isDiving: false,
        flapPhase: a.flapPhase,
        pitch: 0.05,
        bank: -0.25,
        attackAnimTimer: 0,
        hurtFlashTimer: 0,
        emoteSpinTimer: 0,
      });

      a.rig.root.updateMatrixWorld();
      a.rig.leftWingTip.getWorldPosition(_tipL);
      a.rig.rightWingTip.getWorldPosition(_tipR);
      this.wingTrails.updateBirdTrails(
        a.id,
        [_tipL, _tipR],
        true,
        i % 2 === 0 ? '#fef08a' : '#7dd3fc',
        0.14,
        _trailUp,
      );
    }
  }

  private updateModeDynamics(dt: number): void {
    if (this.currentModeId === 'bird_royale') {
      this.safeZoneRadius = Math.max(20, this.safeZoneRadius - dt * 0.55);
      this.safeZoneRing.scale.set(this.safeZoneRadius, 1, this.safeZoneRadius);
      for (const a of this.actors) {
        if (!a.alive) continue;
        if (Math.hypot(a.pos.x, a.pos.z) > this.safeZoneRadius) {
          this.applyDamage(a, null, 7 * dt, 'Буря', false, new THREE.Vector3());
        }
      }
    } else if (this.currentModeId === 'nest_defense') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.waveNumber += 1;
        this.waveTimer = 40;
        if (this.waveNumber <= this.scoreLimit) {
          this.pushAnnouncement(`ВОЛНА ${this.waveNumber}: ВРАГИ НАСТУПАЮТ!`);
          soundEngine.playBirdCry('eagle');
        }
      }
      // Red bots damage central nest when close
      const nestPos = this.builtMap!.centerNestPos;
      for (const a of this.actors) {
        if (!a.alive || a.team !== 'red') continue;
        if (a.pos.distanceTo(nestPos) < 7.5 && a.attackCooldown <= 0) {
          a.attackCooldown = 1.4;
          this.nestHp = Math.max(0, this.nestHp - 18);
          this.particlePool.spawnBurst(nestPos, 8, '#facc15', 8, 0.9, 6);
        }
      }
    }

    // Random funny sky announcements
    this.nextEventTimer -= dt;
    if (this.nextEventTimer <= 0) {
      this.nextEventTimer = 26 + Math.random() * 14;
      const msg = FUNNY_NOTIFICATIONS[Math.floor(Math.random() * FUNNY_NOTIFICATIONS.length)];
      this.pushAnnouncement(msg);
    }
  }

  private updateActor(actor: BirdActor, dt: number): void {
    const built = this.builtMap!;
    const def = BIRD_BY_ID[actor.birdId] ?? BIRD_BY_ID.eagle;
    const phys = deriveBirdPhysics(def.stats);

    // Timers
    if (actor.attackCooldown > 0) actor.attackCooldown -= dt;
    if (actor.attackAnimTimer > 0) actor.attackAnimTimer -= dt;
    if (actor.abilityCooldown > 0) actor.abilityCooldown -= dt;
    if (actor.hurtFlashTimer > 0) actor.hurtFlashTimer -= dt;
    if (actor.invulnTimer > 0) actor.invulnTimer -= dt;
    if (actor.redFuryTimer > 0) actor.redFuryTimer -= dt;
    if (actor.shadowFlightTimer > 0) actor.shadowFlightTimer -= dt;
    if (actor.nightVisionTimer > 0) actor.nightVisionTimer -= dt;
    if (actor.iceSlideTimer > 0) actor.iceSlideTimer -= dt;
    if (actor.confusedTimer > 0) actor.confusedTimer -= dt;
    if (actor.emoteSpinTimer > 0) actor.emoteSpinTimer -= dt;

    // Aura sphere + spinning energy ring for active buffs
    if (actor.redFuryTimer > 0) {
      actor.rig.auraMesh.visible = true;
      actor.rig.auraRing.visible = true;
      (actor.rig.auraMesh.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
      (actor.rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(0xfb923c);
    } else if (actor.shadowFlightTimer > 0) {
      actor.rig.auraMesh.visible = true;
      actor.rig.auraRing.visible = true;
      (actor.rig.auraMesh.material as THREE.MeshBasicMaterial).color.setHex(0x6366f1);
      (actor.rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(0xa5b4fc);
    } else if (actor.nightVisionTimer > 0) {
      actor.rig.auraMesh.visible = true;
      actor.rig.auraRing.visible = true;
      (actor.rig.auraMesh.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
      (actor.rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(0xfef08a);
    } else if (actor.iceSlideTimer > 0) {
      actor.rig.auraMesh.visible = true;
      actor.rig.auraRing.visible = true;
      (actor.rig.auraMesh.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
      (actor.rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(0xbae6fd);
    } else {
      actor.rig.auraMesh.visible = false;
      actor.rig.auraRing.visible = false;
    }

    // KO tumble or respawn
    if (!actor.alive) {
      this.wingTrails.updateBirdTrails(actor.id, [], false, '#ffffff', 0, _trailUp);
      if (actor.isPlayer) this.playerAbilityLight.intensity = 0;
      if (actor.koTimer > 0) {
        actor.koTimer -= dt;
        actor.pos.addScaledVector(actor.vel, dt);
        actor.vel.y -= 18 * dt;
        actor.rig.root.position.copy(actor.pos);
        actor.rig.bodyPivot.rotation.x += dt * 10;
        actor.rig.bodyPivot.rotation.z += dt * 13;
        return;
      }
      actor.rig.root.visible = false;
      if (this.currentModeId === 'bird_royale') return;

      actor.respawnTimer -= dt;
      if (actor.respawnTimer <= 0) {
        this.respawnActor(actor);
      }
      return;
    }

    actor.rig.root.visible = true;
    actor.rig.carriedEgg.visible = actor.hasEnemyEgg;

    // Gather controls (Player vs AI)
    let forwardInput = 0;
    let turnInput = 0;
    let ascendInput = 0;
    let wantsBoost = false;
    let wantsDive = false;
    let wantsAttack = false;
    let wantsAbility = false;
    let wantsInteract = false;
    let wantsLandToggle = false;

    if (actor.isPlayer) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardInput += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardInput -= 0.7;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) turnInput += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) turnInput -= 1;
      if (this.keys.has('Space')) ascendInput += 1;
      if (this.keys.has('ControlLeft') || this.keys.has('ControlRight')) wantsDive = true;
      if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) wantsBoost = true;

      // Merge mobile controls
      if (Math.abs(this.mobileInput.moveY) > 0.08) forwardInput += this.mobileInput.moveY;
      if (Math.abs(this.mobileInput.moveX) > 0.08) turnInput -= this.mobileInput.moveX;
      if (Math.abs(this.mobileInput.altitude) > 0.1) ascendInput += this.mobileInput.altitude;
      if (this.mobileInput.ascend) ascendInput += 1;
      if (this.mobileInput.boost) wantsBoost = true;
      if (this.mobileInput.dive) wantsDive = true;

      let swipePitchDelta = 0;
      if (
        Math.abs(this.mobileInput.cameraDeltaYaw) > 0.01 ||
        Math.abs(this.mobileInput.cameraDeltaPitch) > 0.01
      ) {
        const yawStep =
          this.mobileInput.cameraDeltaYaw * 0.0065 * this.settings.cameraSensitivity;
        const pitchStep =
          this.mobileInput.cameraDeltaPitch * 0.005 * this.settings.cameraSensitivity;
        // Finger swipe steers both bird heading & camera angle smoothly
        actor.yaw -= yawStep;
        this.camYawOffset = THREE.MathUtils.clamp(this.camYawOffset - yawStep * 0.25, -0.75, 0.75);
        this.camPitchOffset = THREE.MathUtils.clamp(
          this.camPitchOffset + pitchStep,
          -0.52,
          0.78,
        );
        this.touchCamCooldown = 1.6;
        swipePitchDelta = this.mobileInput.cameraDeltaPitch;
        this.mobileInput.cameraDeltaYaw = 0;
        this.mobileInput.cameraDeltaPitch = 0;
      } else if (this.touchCamCooldown > 0) {
        this.touchCamCooldown = Math.max(0, this.touchCamCooldown - dt);
      }

      const verticalCmd = computePlayerVerticalInput({
        baseAscendInput: ascendInput,
        wantsDive,
        cameraDeltaPitch: swipePitchDelta,
      });
      ascendInput = verticalCmd.ascendInput;
      if (actor.isGrounded && verticalCmd.swipeTakeoff) {
        ascendInput = Math.max(ascendInput, 0.9);
      }

      if (this.mouseLeftJustPressed || this.mobileAttackQueued) {
        wantsAttack = true;
        this.mouseLeftJustPressed = false;
        this.mobileAttackQueued = false;
      }
      if (this.mobileAbilityQueued) {
        wantsAbility = true;
        this.mobileAbilityQueued = false;
      }
      if (this.mobileInteractQueued) {
        wantsInteract = true;
        this.mobileInteractQueued = false;
      }
      if (this.mobileLandQueued) {
        wantsLandToggle = true;
        this.mobileLandQueued = false;
      }

      // Auto-aim slight yaw nudge if locked target
      if (this.mouseRightHeld && this.lockedTargetId) {
        const tgt = this.actors.find((t) => t.id === this.lockedTargetId && t.alive);
        if (tgt) {
          const desired = Math.atan2(tgt.pos.x - actor.pos.x, tgt.pos.z - actor.pos.z);
          let diff = desired - actor.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          turnInput += THREE.MathUtils.clamp(diff * 2.5, -1, 1);
        }
      }
    } else {
      const botDecision = computeBotDecision(
        actor,
        this.actors,
        {
          mode: this.currentModeId,
          arenaRadius: MAP_BY_ID[this.currentMapId].arenaRadius,
          safeZoneRadius: this.safeZoneRadius,
          blueNestPos: built.blueNestPos,
          redNestPos: built.redNestPos,
          centerNestPos: built.centerNestPos,
          blueEggPos: this.blueEggPos,
          redEggPos: this.redEggPos,
          blueEggState: this.blueEggState,
          redEggState: this.redEggState,
          checkpoints: built.checkpoints,
          pickups: this.pickups,
          groundHeightAt: built.groundHeightAt,
        },
        this.elapsed,
      );

      forwardInput = 0.85;
      turnInput = botDecision.turnInput;
      const altDiff = botDecision.pitchTargetY - actor.pos.y;
      ascendInput = THREE.MathUtils.clamp(altDiff * 0.25, -0.7, 1.0);
      wantsBoost = botDecision.wantsBoost;
      wantsAttack = botDecision.wantsAttack;
      wantsAbility = botDecision.wantsAbility;
      wantsInteract = botDecision.wantsInteract;
    }

    // Stamina & Boost
    actor.isBoosting = wantsBoost && actor.stamina > 4 && (forwardInput > 0.1 || !actor.isGrounded);
    if (actor.isBoosting) {
      actor.stamina = Math.max(0, actor.stamina - 22 * dt);
    } else {
      const regen = actor.isGrounded ? 34 : 15;
      actor.stamina = Math.min(actor.maxStamina, actor.stamina + regen * dt);
    }

    // Ice Slide override (Penguin)
    if (actor.iceSlideTimer > 0) {
      actor.isBoosting = true;
      forwardInput = 1.25;
      for (const other of this.actors) {
        if (!other.alive || other.id === actor.id) continue;
        if (this.isFriendly(actor, other)) continue;
        if (actor.pos.distanceTo(other.pos) < 3.4 && other.invulnTimer <= 0) {
          this.performHit(actor, other, 'ability');
          other.invulnTimer = 0.5;
        }
      }
    }

    // Landing / Takeoff toggle
    const groundY = built.groundHeightAt(actor.pos.x, actor.pos.z) + 0.9;
    if (wantsLandToggle) {
      if (actor.isGrounded) {
        actor.isGrounded = false;
        actor.vel.y = 16;
        soundEngine.playFlap();
      } else if (actor.pos.y - groundY < 5.5) {
        actor.isGrounded = true;
        actor.pos.y = groundY;
        actor.vel.y = 0;
      }
    }
    if (actor.isGrounded && ascendInput > 0.25) {
      actor.isGrounded = false;
      actor.vel.y = 16;
      soundEngine.playFlap();
    }

    // Turning & Banking
    const turnRate = phys.turnRate * (actor.isGrounded ? 1.25 : 1.0);
    actor.yaw += turnInput * turnRate * dt;
    const targetBank = THREE.MathUtils.clamp(-turnInput * 0.55, -0.65, 0.65);
    actor.bank = THREE.MathUtils.damp(actor.bank, actor.isGrounded ? 0 : targetBank, 8, dt);

    // Speed & Flight Physics
    const furySpeedMult = actor.redFuryTimer > 0 ? 1.25 : 1.0;
    const shadowSpeedMult = actor.shadowFlightTimer > 0 ? 1.18 : 1.0;
    const carryPenalty = actor.hasEnemyEgg ? 0.88 : 1.0;
    const targetHorizSpeed = actor.isGrounded
      ? phys.groundSpeed * forwardInput * furySpeedMult
      : (actor.isBoosting ? phys.boostSpeed : phys.baseSpeed * (0.45 + Math.max(-0.3, forwardInput) * 0.65)) *
        furySpeedMult *
        shadowSpeedMult *
        carryPenalty;

    const fwdX = Math.sin(actor.yaw);
    const fwdZ = Math.cos(actor.yaw);

    if (actor.isGrounded) {
      actor.vel.x = THREE.MathUtils.damp(actor.vel.x, fwdX * targetHorizSpeed, 9, dt);
      actor.vel.z = THREE.MathUtils.damp(actor.vel.z, fwdZ * targetHorizSpeed, 9, dt);
      actor.vel.y = 0;
      actor.pos.addScaledVector(actor.vel, dt);
      actor.pos.y = built.groundHeightAt(actor.pos.x, actor.pos.z) + 0.9;
      actor.isDiving = false;
      actor.pitch = THREE.MathUtils.damp(actor.pitch, 0, 8, dt);
    } else {
      const vertStep = computeVerticalTargetVelocity({
        ascendInput,
        wantsDive,
        forwardInput,
        posY: actor.pos.y,
        groundY,
        maxAltitude: MAX_FLIGHT_ALTITUDE,
      });
      actor.isDiving = vertStep.isDiving;
      const diveBoost = actor.isDiving ? 1.32 : 1.0;
      actor.vel.x = THREE.MathUtils.damp(actor.vel.x, fwdX * targetHorizSpeed * diveBoost, 5.5, dt);
      actor.vel.z = THREE.MathUtils.damp(actor.vel.z, fwdZ * targetHorizSpeed * diveBoost, 5.5, dt);

      actor.vel.y = THREE.MathUtils.damp(actor.vel.y, vertStep.targetVy, vertStep.dampRate, dt);
      actor.pos.addScaledVector(actor.vel, dt);

      const newGroundY = built.groundHeightAt(actor.pos.x, actor.pos.z) + 0.9;
      if (actor.pos.y <= newGroundY) {
        actor.pos.y = newGroundY;
        if (actor.isDiving && actor.birdId === 'eagle') {
          this.triggerAoEBlast(actor, 9.5, 'dive');
        }
        actor.isGrounded = wantsDive || actor.vel.y < -8.0;
        if (actor.vel.y < 0) actor.vel.y = 0;
      }

      const targetPitch = THREE.MathUtils.clamp(actor.vel.y * 0.032, -0.65, 0.55);
      actor.pitch = THREE.MathUtils.damp(actor.pitch, targetPitch, 7, dt);
    }

    // Ceiling & Arena Boundary containment
    actor.pos.y = Math.min(MAX_FLIGHT_ALTITUDE, actor.pos.y);
    const maxR = MAP_BY_ID[this.currentMapId].arenaRadius;
    const distFromCenter = Math.hypot(actor.pos.x, actor.pos.z);
    if (distFromCenter > maxR) {
      const clampFactor = maxR / distFromCenter;
      actor.pos.x *= clampFactor;
      actor.pos.z *= clampFactor;
    }

    // Obstacle Collision resolution (buildings, giant tree trunks, cliffs)
    for (const obs of built.obstacles) {
      if (actor.pos.y >= obs.minY && actor.pos.y <= obs.maxY + 1.2) {
        const dx = actor.pos.x - obs.x;
        const dz = actor.pos.z - obs.z;
        const dist = Math.hypot(dx, dz);
        const minDist = obs.radius + 0.9;
        if (dist < minDist && dist > 0.001) {
          actor.pos.x = obs.x + (dx / dist) * minDist;
          actor.pos.z = obs.z + (dz / dist) * minDist;
        }
      }
    }

    // Wind Boost Zones (Flight Race)
    for (const wz of built.windBoosts) {
      if (actor.pos.distanceTo(wz.position) < wz.radius) {
        actor.vel.addScaledVector(wz.direction, 32 * dt);
        actor.stamina = Math.min(actor.maxStamina, actor.stamina + 25 * dt);
      }
    }

    // Checkpoints (Flight Race)
    if (this.currentModeId === 'flight_race' && !actor.raceFinished) {
      const cpPos = built.checkpoints[actor.raceCheckpoint % built.checkpoints.length];
      if (cpPos && actor.pos.distanceTo(cpPos) < 8.5) {
        actor.raceCheckpoint += 1;
        actor.score += 1;
        if (actor.isPlayer) soundEngine.playEggPickup();
        if (actor.raceCheckpoint >= built.checkpoints.length) {
          actor.raceCheckpoint = 0;
          actor.raceLap += 1;
          if (actor.isPlayer) {
            if (actor.raceLap <= this.scoreLimit) {
              this.pushAnnouncement(`КРУГ ${actor.raceLap} ИЗ ${this.scoreLimit}!`);
            }
          }
          if (actor.raceLap > this.scoreLimit) {
            actor.raceFinished = true;
            actor.raceFinishTime = this.matchDurationElapsed;
          }
        }
      }
    }

    // Pickups collection
    for (const p of this.pickups) {
      if (!p.active) continue;
      if (actor.pos.distanceTo(p.pos) < 3.4) {
        p.active = false;
        p.respawnTimer = 14;
        p.mesh.visible = false;
        if (p.type === 'health') {
          actor.hp = Math.min(actor.maxHp, actor.hp + 38);
          if (actor.isPlayer) this.spawnDamageNumber(actor.pos, 38, false, true);
        } else if (p.type === 'stamina') {
          actor.stamina = actor.maxStamina;
        } else {
          actor.redFuryTimer = Math.max(actor.redFuryTimer, 5.5);
        }
        if (actor.isPlayer) soundEngine.playEggPickup();
        this.particlePool.spawnBurst(p.pos, 10, '#22c55e', 8, 0.85, 4);
      }
    }

    // Combat Actions
    if (wantsAttack && actor.attackCooldown <= 0) {
      this.performPrimaryAttack(actor);
    }
    if (wantsAbility && actor.abilityCooldown <= 0) {
      this.performSpecialAbility(actor);
    }
    if (wantsInteract && actor.isPlayer) {
      this.handlePlayerInteract(actor);
    }

    // Update Wing Flapping & 3D Transform
    const horizSpeed = Math.hypot(actor.vel.x, actor.vel.z);
    const flapSpeed = actor.isBoosting ? 18 : 7.5 + horizSpeed * 0.32;
    actor.flapPhase += dt * flapSpeed;

    if (actor.isPlayer && !actor.isGrounded) {
      soundEngine.updateWindSpeed(Math.min(1, horizSpeed / 36));
    }

    actor.rig.root.position.copy(actor.pos);
    actor.rig.root.rotation.y = actor.yaw;
    animateBirdRig(actor.rig, {
      time: this.elapsed,
      speed: horizSpeed,
      isGrounded: actor.isGrounded,
      isDiving: actor.isDiving,
      flapPhase: actor.flapPhase,
      pitch: actor.pitch,
      bank: actor.bank,
      attackAnimTimer: actor.attackAnimTimer,
      hurtFlashTimer: actor.hurtFlashTimer,
      emoteSpinTimer: actor.emoteSpinTimer,
    });

    // Dynamic RTX-style wingtip contrails & player ability light
    actor.rig.root.updateMatrixWorld();
    actor.rig.leftWingTip.getWorldPosition(_tipL);
    actor.rig.rightWingTip.getWorldPosition(_tipR);

    const hasEnergyTrail =
      actor.isBoosting ||
      actor.isDiving ||
      actor.redFuryTimer > 0 ||
      actor.shadowFlightTimer > 0 ||
      actor.iceSlideTimer > 0;
    const showTrail = !actor.isGrounded && (hasEnergyTrail || horizSpeed > 18);
    const trailColor =
      actor.redFuryTimer > 0
        ? '#ef4444'
        : actor.shadowFlightTimer > 0
          ? '#818cf8'
          : actor.iceSlideTimer > 0
            ? '#38bdf8'
            : actor.isBoosting || actor.isDiving
              ? '#fb923c'
              : '#e0f2fe';
    this.wingTrails.updateBirdTrails(
      actor.id,
      [_tipL, _tipR],
      showTrail,
      trailColor,
      hasEnergyTrail ? 0.14 : 0.065,
      _trailUp,
    );

    if (actor.isPlayer) {
      this.playerAbilityLight.position.copy(actor.pos).add(new THREE.Vector3(0, 1.0, 0));
      if (actor.redFuryTimer > 0) {
        this.playerAbilityLight.color.set('#ef4444');
        this.playerAbilityLight.intensity = 4.8;
      } else if (actor.shadowFlightTimer > 0) {
        this.playerAbilityLight.color.set('#818cf8');
        this.playerAbilityLight.intensity = 3.8;
      } else if (actor.nightVisionTimer > 0) {
        this.playerAbilityLight.color.set('#fde047');
        this.playerAbilityLight.intensity = 4.0;
      } else if (actor.iceSlideTimer > 0) {
        this.playerAbilityLight.color.set('#38bdf8');
        this.playerAbilityLight.intensity = 3.6;
      } else if (actor.isBoosting || actor.isDiving) {
        this.playerAbilityLight.color.set('#fb923c');
        this.playerAbilityLight.intensity = 2.4;
      } else {
        this.playerAbilityLight.intensity = 0;
      }
    }
  }

  private isFriendly(a: BirdActor, b: BirdActor): boolean {
    if (this.currentModeId === 'bird_royale' || this.currentModeId === 'flight_race') return false;
    return a.team === b.team;
  }

  private performPrimaryAttack(actor: BirdActor): void {
    actor.attackCooldown = 0.48;
    actor.attackAnimTimer = 0.25;
    if (actor.isPlayer) soundEngine.playPeck();

    const horizSpeed = Math.hypot(actor.vel.x, actor.vel.z);
    const attackType: AttackType = actor.isDiving
      ? 'dive'
      : horizSpeed < 10 && !actor.isGrounded
        ? 'wing_slap'
        : 'peck';

    // Forward lunge toward forward direction
    actor.vel.x += Math.sin(actor.yaw) * 8.5;
    actor.vel.z += Math.cos(actor.yaw) * 8.5;

    const range = attackType === 'wing_slap' || attackType === 'dive' ? 7.4 : 6.5;
    for (const target of this.actors) {
      if (!target.alive || target.id === actor.id || this.isFriendly(actor, target)) continue;
      if (target.invulnTimer > 0) continue;
      if (actor.pos.distanceTo(target.pos) <= range) {
        this.performHit(actor, target, attackType);
      }
    }
  }

  private performSpecialAbility(actor: BirdActor): void {
    const def = BIRD_BY_ID[actor.birdId] ?? BIRD_BY_ID.eagle;
    actor.abilityCooldown = def.abilityCooldown;
    actor.attackAnimTimer = 0.35;
    if (actor.isPlayer) soundEngine.playAbility(actor.birdId);

    const fwdX = Math.sin(actor.yaw);
    const fwdZ = Math.cos(actor.yaw);

    switch (actor.birdId) {
      case 'hummingbird':
        actor.vel.set(fwdX * 48, actor.vel.y * 0.3 + 4, fwdZ * 48);
        actor.invulnTimer = 0.65;
        this.particlePool.spawnBurst(actor.pos, 14, '#10b981', 12, 0.85, 2);
        break;
      case 'pigeon':
        actor.vel.set(-fwdX * 14 + fwdZ * 14, 15, -fwdZ * 14 - fwdX * 14);
        actor.invulnTimer = 0.85;
        this.particlePool.spawnBurst(actor.pos, 22, '#cbd5e1', 11, 1.1, 4);
        break;
      case 'sparrow':
        actor.vel.x += fwdZ * 26;
        actor.vel.z -= fwdX * 26;
        actor.invulnTimer = 1.0;
        this.particlePool.spawnBurst(actor.pos, 12, '#f59e0b', 9, 0.8, 4);
        break;
      case 'parrot':
        this.particlePool.spawnBurst(actor.pos, 26, '#eab308', 14, 1.1, 3);
        for (const other of this.actors) {
          if (!other.alive || other.id === actor.id || this.isFriendly(actor, other)) continue;
          if (actor.pos.distanceTo(other.pos) < 16) {
            other.confusedTimer = 2.6;
          }
        }
        if (actor.isPlayer) this.pushAnnouncement('ГОЛОСОВОЙ ДВОЙНИК СБИЛ ВРАГОВ С ТОЛКУ!');
        break;
      case 'cardinal':
        actor.redFuryTimer = 6.0;
        this.particlePool.spawnBurst(actor.pos, 18, '#ef4444', 12, 1.0, 3);
        break;
      case 'crow':
        actor.shadowFlightTimer = 5.0;
        this.particlePool.spawnBurst(actor.pos, 18, '#6366f1', 10, 1.0, 2);
        break;
      case 'eagle':
        actor.vel.set(fwdX * 32, -26, fwdZ * 32);
        actor.isDiving = true;
        this.triggerAoEBlast(actor, 9.5, 'ability');
        break;
      case 'ostrich':
        actor.vel.y = -28;
        this.triggerAoEBlast(actor, 12.5, 'ability');
        break;
      case 'penguin':
        actor.iceSlideTimer = 2.2;
        this.particlePool.spawnBurst(actor.pos, 18, '#38bdf8', 11, 1.0, 4);
        break;
      case 'shoebill':
        this.triggerAoEBlast(actor, 7.5, 'ability');
        for (const other of this.actors) {
          if (!other.alive || other.id === actor.id || this.isFriendly(actor, other)) continue;
          if (actor.pos.distanceTo(other.pos) < 7.5) {
            other.confusedTimer = 1.6;
          }
        }
        break;
      case 'owl':
        actor.nightVisionTimer = 7.0;
        this.acquireTargetLock();
        this.particlePool.spawnBurst(actor.pos, 14, '#fde047', 9, 0.9, 2);
        break;
      case 'seagull': {
        this.particlePool.spawnBurst(actor.pos, 18, '#ffffff', 12, 1.0, 5);
        for (const other of this.actors) {
          if (!other.alive || other.id === actor.id || this.isFriendly(actor, other)) continue;
          if (actor.pos.distanceTo(other.pos) < 10.5) {
            this.performHit(actor, other, 'grab');
            actor.hp = Math.min(actor.maxHp, actor.hp + 22);
            actor.stamina = Math.min(actor.maxStamina, actor.stamina + 35);
            if (other.hasEnemyEgg) {
              this.dropEggFromActor(other);
              if (actor.isPlayer) this.pushAnnouncement('ЧАЙКА ВЫБИЛА ЯЙЦО!');
            }
          }
        }
        break;
      }
    }
  }

  private triggerAoEBlast(actor: BirdActor, radius: number, attackType: AttackType): void {
    this.particlePool.spawnBurst(actor.pos, 24, '#f97316', 15, 1.15, 6);
    if (actor.isPlayer) {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.45);
      soundEngine.playHit(true);
    }
    for (const target of this.actors) {
      if (!target.alive || target.id === actor.id || this.isFriendly(actor, target)) continue;
      if (actor.pos.distanceTo(target.pos) <= radius) {
        this.performHit(actor, target, attackType);
      }
    }
  }

  private performHit(attacker: BirdActor, target: BirdActor, attackType: AttackType): void {
    const atkDef = BIRD_BY_ID[attacker.birdId] ?? BIRD_BY_ID.eagle;
    const defDef = BIRD_BY_ID[target.birdId] ?? BIRD_BY_ID.eagle;
    const result = computeAttackDamage({
      attackerStats: atkDef.stats,
      defenderStats: defDef.stats,
      attackType,
      attackerSpeed: attacker.vel.length(),
      isRedFury: attacker.redFuryTimer > 0,
      isNightVision: attacker.nightVisionTimer > 0,
    });

    const knockDir = _vecA.copy(target.pos).sub(attacker.pos);
    if (knockDir.lengthSq() < 0.01) knockDir.set(0, 1, 0);
    knockDir.normalize().multiplyScalar(result.knockback);
    knockDir.y += 5.5;

    const methodName =
      attackType === 'dive'
        ? 'Пике'
        : attackType === 'wing_slap'
          ? 'Удар крылом'
          : attackType === 'ability'
            ? atkDef.abilityName
            : 'Клевок';

    this.applyDamage(target, attacker, result.damage, methodName, result.isCrit, knockDir);
  }

  private applyDamage(
    target: BirdActor,
    attacker: BirdActor | null,
    amount: number,
    method: string,
    isCrit: boolean,
    knockbackVec: THREE.Vector3,
  ): void {
    if (!target.alive) return;
    target.hp -= amount;
    target.hurtFlashTimer = 0.08;
    target.vel.add(knockbackVec);

    const def = BIRD_BY_ID[target.birdId] ?? BIRD_BY_ID.eagle;
    this.particlePool.spawnBurst(target.pos, isCrit ? 18 : 9, def.primaryColor, 11, 0.9, 8);

    if (attacker?.isPlayer || target.isPlayer) {
      this.spawnDamageNumber(target.pos, Math.round(amount), isCrit);
      soundEngine.playHit(isCrit || target.hp <= 0);
    }
    if (target.isPlayer) {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + (isCrit ? 0.55 : 0.3));
    }
    if (attacker?.isPlayer && isCrit) {
      this.hitstopTimer = 0.04;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
    }

    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.koTimer = 0.45;
      target.respawnTimer = 3.2;
      target.deaths += 1;
      target.vel.set(knockbackVec.x * 1.4, 12, knockbackVec.z * 1.4);

      if (target.hasEnemyEgg) {
        this.dropEggFromActor(target);
      }

      if (attacker) {
        attacker.kills += 1;
        attacker.score += 100;
        if (this.currentModeId === 'team_deathmatch') {
          if (attacker.team === 'blue') this.blueScore += 1;
          else if (attacker.team === 'red') this.redScore += 1;
        }
        this.killFeed.unshift({
          id: `${Date.now()}_${Math.random()}`,
          killerName: attacker.name,
          victimName: target.name,
          killerTeam: attacker.team,
          victimTeam: target.team,
          method,
          timestamp: performance.now(),
        });
        this.killFeed = this.killFeed.slice(0, 5);
        if (target.isPlayer) {
          this.pushAnnouncement('ВАС ЖЁСТКО ЗАКЛЕВАЛИ!');
        }
      }
      this.particlePool.spawnBurst(target.pos, 26, def.secondaryColor, 15, 1.1, 7);
    }
  }

  private spawnDamageNumber(
    worldPos: THREE.Vector3,
    amount: number,
    isCrit: boolean,
    isHeal = false,
  ): void {
    _vecB.copy(worldPos).add(new THREE.Vector3(0, 1.3, 0)).project(this.camera);
    if (_vecB.z < -1 || _vecB.z > 1) return;
    const screenX = (_vecB.x * 0.5 + 0.5) * 100;
    const screenY = (-_vecB.y * 0.5 + 0.5) * 100;
    if (screenX < 5 || screenX > 95 || screenY < 5 || screenY > 95) return;

    this.damageNumbers.push({
      id: `${performance.now()}_${Math.random()}`,
      amount: Math.max(1, amount),
      screenX,
      screenY,
      isCrit,
      isHeal,
      createdAt: performance.now(),
    });
    if (this.damageNumbers.length > 10) this.damageNumbers.shift();
  }

  private respawnActor(actor: BirdActor): void {
    actor.alive = true;
    actor.hp = actor.maxHp;
    actor.stamina = actor.maxStamina;
    actor.invulnTimer = 2.0;
    actor.koTimer = 0;
    actor.confusedTimer = 0;
    actor.rig.bodyPivot.rotation.set(0, 0, 0);
    const spawn = this.getSpawnPosition(this.currentModeId, actor.team, Math.floor(Math.random() * 5));
    actor.pos.copy(spawn);
    actor.vel.set(0, 0, 0);
    actor.isGrounded = false;
  }

  private handlePlayerInteract(player: BirdActor): void {
    if (this.currentModeId === 'capture_egg') {
      const built = this.builtMap!;
      const enemyEggPos = player.team === 'blue' ? this.redEggPos : this.blueEggPos;
      const enemyEggState = player.team === 'blue' ? this.redEggState : this.blueEggState;
      const ownEggPos = player.team === 'blue' ? this.blueEggPos : this.redEggPos;
      const ownEggState = player.team === 'blue' ? this.blueEggState : this.redEggState;
      const ownNest = player.team === 'blue' ? built.blueNestPos : built.redNestPos;

      if (!player.hasEnemyEgg && enemyEggState !== 'carried' && player.pos.distanceTo(enemyEggPos) < 6.5) {
        this.pickupEnemyEgg(player);
        return;
      }
      if (ownEggState === 'dropped' && player.pos.distanceTo(ownEggPos) < 6.5) {
        this.returnOwnEgg(player.team, ownNest);
        return;
      }
    }
  }

  private pickupEnemyEgg(actor: BirdActor): void {
    actor.hasEnemyEgg = true;
    if (actor.team === 'blue') {
      this.redEggState = 'carried';
      this.redEggMesh.visible = false;
    } else {
      this.blueEggState = 'carried';
      this.blueEggMesh.visible = false;
    }
    soundEngine.playEggPickup();
  }

  private dropEggFromActor(actor: BirdActor): void {
    if (!actor.hasEnemyEgg) return;
    actor.hasEnemyEgg = false;
    const gy = this.builtMap!.groundHeightAt(actor.pos.x, actor.pos.z) + 1.4;
    if (actor.team === 'blue') {
      this.redEggState = 'dropped';
      this.redEggPos.set(actor.pos.x, gy, actor.pos.z);
      this.redEggMesh.position.copy(this.redEggPos);
      this.redEggMesh.visible = true;
    } else {
      this.blueEggState = 'dropped';
      this.blueEggPos.set(actor.pos.x, gy, actor.pos.z);
      this.blueEggMesh.position.copy(this.blueEggPos);
      this.blueEggMesh.visible = true;
    }
  }

  private returnOwnEgg(team: Team, nestPos: THREE.Vector3): void {
    if (team === 'blue') {
      this.blueEggState = 'at_base';
      this.blueEggPos.copy(nestPos).add(new THREE.Vector3(0, 1.4, 0));
      this.blueEggMesh.position.copy(this.blueEggPos);
      this.blueEggMesh.visible = true;
      this.pushAnnouncement('СИНЕЕ ЯЙЦО ВОЗВРАЩЕНО В ГНЕЗДО!');
    } else {
      this.redEggState = 'at_base';
      this.redEggPos.copy(nestPos).add(new THREE.Vector3(0, 1.4, 0));
      this.redEggMesh.position.copy(this.redEggPos);
      this.redEggMesh.visible = true;
      this.pushAnnouncement('КРАСНОЕ ЯЙЦО ВОЗВРАЩЕНО В ГНЕЗДО!');
    }
    soundEngine.playEggPickup();
  }

  private updateCaptureTheEgg(): void {
    const built = this.builtMap!;
    this.blueEggMesh.rotation.y += 0.03;
    this.redEggMesh.rotation.y += 0.03;

    for (const actor of this.actors) {
      if (!actor.alive) continue;
      const ownNest = actor.team === 'blue' ? built.blueNestPos : built.redNestPos;
      const enemyEggPos = actor.team === 'blue' ? this.redEggPos : this.blueEggPos;
      const enemyEggState = actor.team === 'blue' ? this.redEggState : this.blueEggState;
      const ownEggPos = actor.team === 'blue' ? this.blueEggPos : this.redEggPos;
      const ownEggState = actor.team === 'blue' ? this.blueEggState : this.redEggState;

      // Auto-pickup for bots (player uses E or close touch proximity < 3.6m for seamless flow)
      const pickupRange = actor.isPlayer ? 3.6 : 5.2;
      if (!actor.hasEnemyEgg && enemyEggState !== 'carried' && actor.pos.distanceTo(enemyEggPos) < pickupRange) {
        this.pickupEnemyEgg(actor);
      }

      // Return dropped friendly egg on contact
      if (ownEggState === 'dropped' && actor.pos.distanceTo(ownEggPos) < 4.5) {
        this.returnOwnEgg(actor.team, ownNest);
      }

      // Score capture at own nest!
      if (actor.hasEnemyEgg && actor.pos.distanceTo(ownNest) < 6.8) {
        actor.hasEnemyEgg = false;
        actor.captures += 1;
        actor.score += 350;
        if (actor.team === 'blue') {
          this.blueScore += 1;
          this.redEggState = 'at_base';
          this.redEggPos.copy(built.redNestPos).add(new THREE.Vector3(0, 1.4, 0));
          this.redEggMesh.position.copy(this.redEggPos);
          this.redEggMesh.visible = true;
          this.pushAnnouncement(`СИНИЕ ЗАХВАТИЛИ ЯЙЦО! (${this.blueScore}:${this.redScore})`);
        } else {
          this.redScore += 1;
          this.blueEggState = 'at_base';
          this.blueEggPos.copy(built.blueNestPos).add(new THREE.Vector3(0, 1.4, 0));
          this.blueEggMesh.position.copy(this.blueEggPos);
          this.blueEggMesh.visible = true;
          this.pushAnnouncement(`КРАСНЫЕ ЗАХВАТИЛИ ЯЙЦО! (${this.blueScore}:${this.redScore})`);
        }
        soundEngine.playEggCapture();
        this.particlePool.spawnBurst(ownNest, 28, '#facc15', 16, 1.2, 6);
      }
    }
  }

  private updateCamera(dt: number): void {
    const player = this.actors.find((a) => a.isPlayer);
    if (!player || !this.builtMap) return;

    // Gentle auto-follow yaw decay only when neither mouse-looking nor touch-swiping
    if (
      this.settings.cameraAutoFollow &&
      !this.pointerLocked &&
      !this.mouseRightHeld &&
      this.touchCamCooldown <= 0
    ) {
      this.camYawOffset = THREE.MathUtils.damp(this.camYawOffset, 0, 2.2, dt);
    }

    const totalYaw = player.yaw + this.camYawOffset;
    const dist = 11.8;
    const horizDist = Math.cos(this.camPitchOffset) * dist;
    const vertOffset = Math.sin(this.camPitchOffset) * dist + 2.4;

    _camDesired.set(
      player.pos.x - Math.sin(totalYaw) * horizDist,
      player.pos.y + vertOffset,
      player.pos.z - Math.cos(totalYaw) * horizDist,
    );

    // Clamp above terrain so camera never clips underground
    const camGround = this.builtMap.groundHeightAt(_camDesired.x, _camDesired.z) + 1.5;
    if (_camDesired.y < camGround) _camDesired.y = camGround;

    // Smooth exponential camera damping
    const k = 1 - Math.exp(-9.5 * dt);
    this.camera.position.lerp(_camDesired, k);

    _camLook.set(
      player.pos.x + Math.sin(player.yaw) * 4.5,
      player.pos.y + 1.2,
      player.pos.z + Math.cos(player.yaw) * 4.5,
    );
    this.camera.lookAt(_camLook);

    // Trauma shake
    if (this.cameraTrauma > 0.01) {
      const shake = this.cameraTrauma * this.cameraTrauma * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
    }

    // Dynamic FOV kick on boost / dive
    const targetFov =
      this.settings.fov + (player.isBoosting ? 9 : player.isDiving ? 6 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    // Keep SkyDome, WaterShader, and Directional Sun Shadow frustum synced
    this.skyDome?.update(this.camera.position, this.elapsed);
    this.waterSurface?.update(this.elapsed);
    if (this.skyDome) {
      this.sunLight.target.position.set(player.pos.x, 0, player.pos.z);
      this.sunLight.position
        .copy(this.sunLight.target.position)
        .addScaledVector(this.skyDome.sunDir, 130);
    }
  }

  private computeRaceRank(actor?: BirdActor): number {
    if (!actor || this.currentModeId !== 'flight_race') return 1;
    const sorted = [...this.actors].sort((a, b) => {
      if (a.raceFinished !== b.raceFinished) return a.raceFinished ? -1 : 1;
      if (a.raceFinished && b.raceFinished) return a.raceFinishTime - b.raceFinishTime;
      if (a.raceLap !== b.raceLap) return b.raceLap - a.raceLap;
      return b.raceCheckpoint - a.raceCheckpoint;
    });
    return sorted.findIndex((a) => a.id === actor.id) + 1;
  }

  private buildScoreboard(): ScoreboardRow[] {
    return [...this.actors]
      .sort((a, b) => b.score - a.score || b.kills - a.kills)
      .map((a) => ({
        id: a.id,
        name: a.name,
        birdId: a.birdId,
        birdName: (BIRD_BY_ID[a.birdId] ?? BIRD_BY_ID.eagle).name,
        team: a.team,
        kills: a.kills,
        deaths: a.deaths,
        captures: a.captures,
        score: a.score,
        isPlayer: a.isPlayer,
        alive: a.alive,
      }));
  }

  private emitHud(): void {
    const player = this.actors.find((a) => a.isPlayer);
    if (!player || !this.builtMap) return;
    const def = BIRD_BY_ID[player.birdId] ?? BIRD_BY_ID.eagle;

    const minimapEntities: MinimapEntity[] = this.actors
      .filter((a) => a.alive)
      .map((a) => ({
        id: a.id,
        x: a.pos.x,
        z: a.pos.z,
        team: a.team,
        isPlayer: a.isPlayer,
      }));

    if (this.currentModeId === 'capture_egg') {
      minimapEntities.push(
        { id: 'egg_blue', x: this.blueEggPos.x, z: this.blueEggPos.z, team: 'blue', isEgg: true },
        { id: 'egg_red', x: this.redEggPos.x, z: this.redEggPos.z, team: 'red', isEgg: true },
      );
    } else if (this.currentModeId === 'flight_race') {
      const cp = this.builtMap.checkpoints[player.raceCheckpoint % this.builtMap.checkpoints.length];
      if (cp) {
        minimapEntities.push({ id: 'cp_next', x: cp.x, z: cp.z, team: 'neutral', isCheckpoint: true });
      }
    }

    let interactPrompt: string | null = null;
    if (this.currentModeId === 'capture_egg') {
      const enemyEggPos = player.team === 'blue' ? this.redEggPos : this.blueEggPos;
      const enemyEggState = player.team === 'blue' ? this.redEggState : this.blueEggState;
      const ownEggPos = player.team === 'blue' ? this.blueEggPos : this.redEggPos;
      const ownEggState = player.team === 'blue' ? this.blueEggState : this.redEggState;
      if (!player.hasEnemyEgg && enemyEggState !== 'carried' && player.pos.distanceTo(enemyEggPos) < 8) {
        interactPrompt = 'Нажмите E — Схватить вражеское яйцо!';
      } else if (ownEggState === 'dropped' && player.pos.distanceTo(ownEggPos) < 8) {
        interactPrompt = 'Нажмите E — Вернуть своё яйцо!';
      }
    }

    const lockedTarget = this.lockedTargetId
      ? this.actors.find((a) => a.id === this.lockedTargetId && a.alive)
      : null;

    this.onHudUpdate({
      mode: this.currentModeId,
      map: this.currentMapId,
      hp: Math.round(player.hp),
      maxHp: player.maxHp,
      stamina: Math.round(player.stamina),
      maxStamina: player.maxStamina,
      speedKmh: Math.round(player.vel.length() * 3.6),
      altitude: Math.max(
        0,
        Math.round(player.pos.y - this.builtMap.groundHeightAt(player.pos.x, player.pos.z)),
      ),
      isGrounded: player.isGrounded,
      isDiving: player.isDiving,
      isBoosting: player.isBoosting,
      hasEnemyEgg: player.hasEnemyEgg,
      abilityCooldownRemaining: Math.max(0, player.abilityCooldown),
      abilityCooldownTotal: def.abilityCooldown,
      attackCooldownRemaining: Math.max(0, player.attackCooldown),
      blueScore: this.blueScore,
      redScore: this.redScore,
      scoreLimit: this.scoreLimit,
      timeRemainingSec: Math.ceil(this.matchTimeRemaining),
      blueEggStatus: this.blueEggState,
      redEggStatus: this.redEggState,
      nestHp: Math.round(this.nestHp),
      nestMaxHp: this.nestMaxHp,
      waveNumber: this.waveNumber,
      aliveCount: this.actors.filter((a) => a.alive).length,
      totalCount: this.actors.length,
      safeZoneRadius: Math.round(this.safeZoneRadius),
      raceLap: Math.min(this.scoreLimit, player.raceLap),
      raceTotalLaps: this.scoreLimit,
      raceCheckpoint: player.raceCheckpoint + 1,
      raceTotalCheckpoints: this.builtMap.checkpoints.length,
      racePosition: this.computeRaceRank(player),
      interactPrompt,
      activeEmoteText: this.activeEmoteText,
      nightVisionActive: player.nightVisionTimer > 0,
      redFuryActive: player.redFuryTimer > 0,
      shadowFlightActive: player.shadowFlightTimer > 0,
      lockedTargetName: lockedTarget ? lockedTarget.name : null,
      lockedTargetHpPct: lockedTarget
        ? Math.round((lockedTarget.hp / lockedTarget.maxHp) * 100)
        : null,
      minimapEntities,
      playerYaw: player.yaw,
      arenaRadius: MAP_BY_ID[this.currentMapId].arenaRadius,
      killFeed: [...this.killFeed],
      scoreboard: this.buildScoreboard(),
      announcement: this.announcementText,
      damageNumbers: [...this.damageNumbers],
      playerKills: player.kills,
      playerDeaths: player.deaths,
      playerCaptures: player.captures,
    });
  }

  private finishMatch(victory: boolean, headline: string): void {
    this.phase = 'gameover';
    soundEngine.stopAmbientFlight();
    if (victory) soundEngine.playVictory();
    else soundEngine.playDefeat();

    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }

    if (this.currentModeId === 'bird_royale') {
      applyBirdRoyaleSurvivorBonus(this.actors, victory);
    }

    const player = this.actors.find((a) => a.isPlayer);
    this.onMatchEnd({
      victory,
      mode: this.currentModeId,
      map: this.currentMapId,
      birdId: player?.birdId ?? 'eagle',
      blueScore: this.blueScore,
      redScore: this.redScore,
      playerKills: player?.kills ?? 0,
      playerDeaths: player?.deaths ?? 0,
      playerCaptures: player?.captures ?? 0,
      racePosition: this.currentModeId === 'flight_race' ? this.computeRaceRank(player) : undefined,
      survivalRank:
        this.currentModeId === 'bird_royale'
          ? victory
            ? 1
            : this.actors.filter((a) => a.alive).length + 1
          : undefined,
      durationSec: Math.round(this.matchDurationElapsed),
      xpEarned: 0,
      feathersEarned: 0,
      eggsEarned: 0,
      headline,
      scoreboard: this.buildScoreboard(),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    soundEngine.stopAmbientFlight();
    this.clearWorld();
    if (this.previewRig) {
      this.previewRig.dispose();
      this.previewRig = null;
    }
    this.particlePool.dispose();
    this.wingTrails.dispose();
    this.blueEggMesh.geometry.dispose();
    (this.blueEggMesh.material as THREE.Material).dispose();
    this.redEggMesh.geometry.dispose();
    (this.redEggMesh.material as THREE.Material).dispose();
    this.centerNestMesh.geometry.dispose();
    (this.centerNestMesh.material as THREE.Material).dispose();
    this.safeZoneRing.geometry.dispose();
    (this.safeZoneRing.material as THREE.Material).dispose();
    this.envRT?.dispose();
    this.renderer.dispose();
  }
}
