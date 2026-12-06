import { INITIAL_QUESTS } from '../data/birds';
import { GameSettings, PlayerProfile } from '../types/game';

const STORAGE_KEY = 'bird_game_3_profile_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'high',
  shadowsEnabled: true,
  soundVolume: 0.7,
  musicVolume: 0.35,
  mouseSensitivity: 1.0,
  cameraSensitivity: 1.0,
  fov: 72,
  resolutionScale: 1.0,
  mobileButtonScale: 1.0,
  mobileLayoutMirrored: false,
  cameraAutoFollow: true,
};

export function createDefaultProfile(): PlayerProfile {
  return {
    nickname: 'НебесныйАс',
    xp: 0,
    level: 1,
    totalWins: 0,
    totalMatches: 0,
    totalEliminations: 0,
    feathers: 350,
    goldenEggs: 3,
    unlockedBirds: ['hummingbird', 'pigeon', 'sparrow', 'cardinal', 'eagle', 'seagull'],
    selectedBird: 'eagle',
    unlockedCosmetics: ['banner_sky'],
    equippedSkin: null,
    equippedHat: null,
    equippedGlasses: null,
    equippedAccessory: null,
    equippedBanner: 'banner_sky',
    equippedEmote: 'emote_flex',
    lastDailyClaimDate: null,
    dailyStreak: 0,
    quests: INITIAL_QUESTS.map((q) => ({ ...q })),
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const base = createDefaultProfile();
    return {
      ...base,
      ...parsed,
      unlockedBirds:
        Array.isArray(parsed.unlockedBirds) && parsed.unlockedBirds.length > 0
          ? parsed.unlockedBirds
          : base.unlockedBirds,
      unlockedCosmetics:
        Array.isArray(parsed.unlockedCosmetics) && parsed.unlockedCosmetics.length > 0
          ? parsed.unlockedCosmetics
          : base.unlockedCosmetics,
      quests:
        Array.isArray(parsed.quests) && parsed.quests.length > 0
          ? parsed.quests
          : base.quests,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}
