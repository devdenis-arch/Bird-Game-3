export type BirdClass = 'light' | 'medium' | 'heavy' | 'special';

export type BirdRarity = 'Обычная' | 'Редкая' | 'Эпическая' | 'Легендарная';

export type BirdId =
  | 'hummingbird'
  | 'pigeon'
  | 'sparrow'
  | 'parrot'
  | 'cardinal'
  | 'crow'
  | 'eagle'
  | 'ostrich'
  | 'penguin'
  | 'shoebill'
  | 'owl'
  | 'seagull';

export type GameModeId =
  | 'capture_egg'
  | 'team_deathmatch'
  | 'bird_royale'
  | 'nest_defense'
  | 'flight_race';

export type MapId = 'jungle' | 'frozen' | 'urban' | 'sky';

export type Team = 'blue' | 'red' | 'neutral';

export type AIPersonality = 'AGGRESSIVE' | 'DEFENSIVE' | 'SCOUT' | 'SUPPORT';

export type AttackType = 'peck' | 'wing_slap' | 'dive' | 'grab' | 'ability';

export type GamePhase = 'title' | 'loading' | 'playing' | 'paused' | 'gameover';

export interface BirdStats {
  speed: number; // 1-10
  damage: number; // 1-10
  defense: number; // 1-10
  agility: number; // 1-10
}

export interface BirdDefinition {
  id: BirdId;
  name: string;
  birdClass: BirdClass;
  classLabel: string;
  role: string;
  rarity: BirdRarity;
  stats: BirdStats;
  abilityName: string;
  abilityDesc: string;
  abilityCooldown: number; // seconds
  description: string;
  unlockCostFeathers: number;
  unlockCostEggs: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  beakColor: string;
  scale: number;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  skyTopColor: string;
  skyBottomColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  groundColor: string;
  accentColor: string;
  arenaRadius: number;
}

export interface GameModeDefinition {
  id: GameModeId;
  name: string;
  shortDesc: string;
  rules: string[];
  scoreLimit: number;
  matchDurationSec: number;
  botCount: number;
}

export type CosmeticCategory = 'skin' | 'hat' | 'glasses' | 'accessory' | 'emote' | 'banner';

export interface CosmeticItem {
  id: string;
  name: string;
  category: CosmeticCategory;
  description: string;
  costFeathers: number;
  costEggs: number;
  colorHex?: string;
  previewTag: string;
}

export interface QuestProgress {
  id: string;
  title: string;
  description: string;
  target: number;
  current: number;
  rewardFeathers: number;
  rewardEggs: number;
  claimed: boolean;
}

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  shadowsEnabled: boolean;
  soundVolume: number; // 0 - 1
  musicVolume: number; // 0 - 1
  mouseSensitivity: number; // 0.3 - 2.5
  cameraSensitivity: number; // 0.3 - 2.5
  fov: number; // 55 - 95
  resolutionScale: number; // 0.65 - 1.0
  mobileButtonScale: number; // 0.8 - 1.3
  mobileLayoutMirrored: boolean;
  cameraAutoFollow: boolean;
}

export interface PlayerProfile {
  nickname: string;
  xp: number;
  level: number;
  totalWins: number;
  totalMatches: number;
  totalEliminations: number;
  feathers: number;
  goldenEggs: number;
  unlockedBirds: BirdId[];
  selectedBird: BirdId;
  unlockedCosmetics: string[];
  equippedSkin: string | null;
  equippedHat: string | null;
  equippedGlasses: string | null;
  equippedAccessory: string | null;
  equippedBanner: string;
  equippedEmote: string;
  lastDailyClaimDate: string | null;
  dailyStreak: number;
  quests: QuestProgress[];
  settings: GameSettings;
}

export interface MinimapEntity {
  id: string;
  x: number;
  z: number;
  team: Team;
  isPlayer?: boolean;
  isEgg?: boolean;
  isCheckpoint?: boolean;
  isPickup?: boolean;
}

export interface ScoreboardRow {
  id: string;
  name: string;
  birdId: BirdId;
  birdName: string;
  team: Team;
  kills: number;
  deaths: number;
  captures: number;
  score: number;
  isPlayer: boolean;
  alive: boolean;
}

export interface KillFeedEntry {
  id: string;
  killerName: string;
  victimName: string;
  killerTeam: Team;
  victimTeam: Team;
  method: string;
  timestamp: number;
}

export interface DamageNumberEvent {
  id: string;
  amount: number;
  screenX: number;
  screenY: number;
  isCrit: boolean;
  isHeal?: boolean;
  createdAt: number;
}

export interface MatchHUDState {
  mode: GameModeId;
  map: MapId;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  speedKmh: number;
  altitude: number;
  isGrounded: boolean;
  isDiving: boolean;
  isBoosting: boolean;
  hasEnemyEgg: boolean;
  abilityCooldownRemaining: number;
  abilityCooldownTotal: number;
  attackCooldownRemaining: number;
  blueScore: number;
  redScore: number;
  scoreLimit: number;
  timeRemainingSec: number;
  blueEggStatus: 'at_base' | 'carried' | 'dropped';
  redEggStatus: 'at_base' | 'carried' | 'dropped';
  nestHp: number;
  nestMaxHp: number;
  waveNumber: number;
  aliveCount: number;
  totalCount: number;
  safeZoneRadius: number;
  raceLap: number;
  raceTotalLaps: number;
  raceCheckpoint: number;
  raceTotalCheckpoints: number;
  racePosition: number;
  interactPrompt: string | null;
  activeEmoteText: string | null;
  nightVisionActive: boolean;
  redFuryActive: boolean;
  shadowFlightActive: boolean;
  lockedTargetName: string | null;
  lockedTargetHpPct: number | null;
  minimapEntities: MinimapEntity[];
  playerYaw: number;
  arenaRadius: number;
  killFeed: KillFeedEntry[];
  scoreboard: ScoreboardRow[];
  announcement: string | null;
  damageNumbers: DamageNumberEvent[];
  playerKills: number;
  playerDeaths: number;
  playerCaptures: number;
}

export interface MatchResult {
  victory: boolean;
  mode: GameModeId;
  map: MapId;
  birdId: BirdId;
  blueScore: number;
  redScore: number;
  playerKills: number;
  playerDeaths: number;
  playerCaptures: number;
  racePosition?: number;
  survivalRank?: number;
  durationSec: number;
  xpEarned: number;
  feathersEarned: number;
  eggsEarned: number;
  headline: string;
  scoreboard: ScoreboardRow[];
}
