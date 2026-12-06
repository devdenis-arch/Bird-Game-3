import {
  AttackType,
  BirdDefinition,
  BirdStats,
  CosmeticItem,
  GameModeId,
  PlayerProfile,
} from '../types/game';

export interface DerivedBirdPhysics {
  maxHp: number;
  maxStamina: number;
  baseSpeed: number;
  boostSpeed: number;
  turnRate: number;
  baseDamage: number;
  damageReduction: number;
  groundSpeed: number;
}

export function deriveBirdPhysics(stats: BirdStats): DerivedBirdPhysics {
  const maxHp = Math.round(75 + stats.defense * 11);
  const maxStamina = Math.round(80 + stats.agility * 6);
  const baseSpeed = 16 + stats.speed * 1.85;
  const boostSpeed = baseSpeed * (1.45 + stats.agility * 0.025);
  const turnRate = 1.6 + stats.agility * 0.22;
  const baseDamage = 10 + stats.damage * 2.4;
  const damageReduction = Math.min(0.45, stats.defense * 0.042);
  const groundSpeed = stats.speed >= 8 && stats.agility <= 4 ? baseSpeed * 1.15 : baseSpeed * 0.55;

  return {
    maxHp,
    maxStamina,
    baseSpeed,
    boostSpeed,
    turnRate,
    baseDamage,
    damageReduction,
    groundSpeed,
  };
}

export function computeAttackDamage(params: {
  attackerStats: BirdStats;
  defenderStats: BirdStats;
  attackType: AttackType;
  attackerSpeed: number;
  isRedFury?: boolean;
  isNightVision?: boolean;
}): { damage: number; knockback: number; isCrit: boolean } {
  const { attackerStats, defenderStats, attackType, attackerSpeed, isRedFury, isNightVision } =
    params;
  const atk = deriveBirdPhysics(attackerStats);
  const def = deriveBirdPhysics(defenderStats);

  let multiplier = 1.0;
  let knockback = 8;

  switch (attackType) {
    case 'peck':
      multiplier = 1.0;
      knockback = 7;
      break;
    case 'wing_slap':
      multiplier = 1.25;
      knockback = 19;
      break;
    case 'dive': {
      const speedBonus = Math.min(0.85, Math.max(0, (attackerSpeed - 15) / 28));
      multiplier = 1.45 + speedBonus;
      knockback = 18;
      break;
    }
    case 'grab':
      multiplier = 0.7;
      knockback = 4;
      break;
    case 'ability':
      multiplier = 1.6;
      knockback = 22;
      break;
  }

  let furyMult = isRedFury ? 1.38 : 1.0;
  let critMult = 1.0;
  let isCrit = attackType === 'dive' && attackerSpeed > 26;
  if (isNightVision) {
    critMult = 1.25;
    isCrit = true;
  }

  const rawDamage = atk.baseDamage * multiplier * furyMult * critMult;
  const finalDamage = Math.max(3, Math.round(rawDamage * (1 - def.damageReduction)));

  return {
    damage: finalDamage,
    knockback,
    isCrit,
  };
}

export function xpRequiredForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(100, level));
  return 120 + (clamped - 1) * 65;
}

export function applyMatchRewards(
  profile: PlayerProfile,
  params: {
    victory: boolean;
    kills: number;
    captures: number;
    mode: GameModeId;
  },
): {
  updatedProfile: PlayerProfile;
  xpEarned: number;
  feathersEarned: number;
  eggsEarned: number;
} {
  const baseXp = params.victory ? 160 : 80;
  const xpEarned = baseXp + params.kills * 28 + params.captures * 65;
  const feathersEarned =
    (params.victory ? 95 : 40) + params.kills * 15 + params.captures * 35;
  const eggsEarned = params.victory ? 1 + (params.captures >= 2 ? 1 : 0) : 0;

  let xp = profile.xp + xpEarned;
  let level = profile.level;
  while (level < 100 && xp >= xpRequiredForLevel(level)) {
    xp -= xpRequiredForLevel(level);
    level += 1;
  }
  if (level >= 100) {
    level = 100;
    xp = Math.min(xp, xpRequiredForLevel(100));
  }

  const quests = profile.quests.map((q) => {
    let nextCurrent = q.current;
    if (q.id === 'q_elim') nextCurrent = Math.min(q.target, q.current + params.kills);
    if (q.id === 'q_capture' && params.mode === 'capture_egg') {
      nextCurrent = Math.min(q.target, q.current + params.captures);
    }
    if (q.id === 'q_win' && params.victory) {
      nextCurrent = Math.min(q.target, q.current + 1);
    }
    return { ...q, current: nextCurrent };
  });

  const updatedProfile: PlayerProfile = {
    ...profile,
    xp,
    level,
    totalWins: profile.totalWins + (params.victory ? 1 : 0),
    totalMatches: profile.totalMatches + 1,
    totalEliminations: profile.totalEliminations + params.kills,
    feathers: profile.feathers + feathersEarned,
    goldenEggs: profile.goldenEggs + eggsEarned,
    quests,
  };

  return { updatedProfile, xpEarned, feathersEarned, eggsEarned };
}

export function canAffordUnlock(
  profile: PlayerProfile,
  costFeathers: number,
  costEggs: number,
): boolean {
  return profile.feathers >= costFeathers && profile.goldenEggs >= costEggs;
}

export function purchaseBird(
  profile: PlayerProfile,
  bird: BirdDefinition,
): { ok: boolean; profile: PlayerProfile; reason?: string } {
  if (profile.unlockedBirds.includes(bird.id)) {
    return {
      ok: true,
      profile: { ...profile, selectedBird: bird.id },
    };
  }
  if (!canAffordUnlock(profile, bird.unlockCostFeathers, bird.unlockCostEggs)) {
    return {
      ok: false,
      profile,
      reason: 'Недостаточно перьев или золотых яиц',
    };
  }
  return {
    ok: true,
    profile: {
      ...profile,
      feathers: profile.feathers - bird.unlockCostFeathers,
      goldenEggs: profile.goldenEggs - bird.unlockCostEggs,
      unlockedBirds: [...profile.unlockedBirds, bird.id],
      selectedBird: bird.id,
    },
  };
}

export function purchaseOrEquipCosmetic(
  profile: PlayerProfile,
  item: CosmeticItem,
): { ok: boolean; profile: PlayerProfile; reason?: string } {
  let nextProfile = { ...profile };
  const owned = profile.unlockedCosmetics.includes(item.id);
  if (!owned) {
    if (!canAffordUnlock(profile, item.costFeathers, item.costEggs)) {
      return {
        ok: false,
        profile,
        reason: 'Недостаточно ресурсов для покупки',
      };
    }
    nextProfile = {
      ...nextProfile,
      feathers: nextProfile.feathers - item.costFeathers,
      goldenEggs: nextProfile.goldenEggs - item.costEggs,
      unlockedCosmetics: [...nextProfile.unlockedCosmetics, item.id],
    };
  }

  switch (item.category) {
    case 'skin':
      nextProfile.equippedSkin = nextProfile.equippedSkin === item.id ? null : item.id;
      break;
    case 'hat':
      nextProfile.equippedHat = nextProfile.equippedHat === item.id ? null : item.id;
      break;
    case 'glasses':
      nextProfile.equippedGlasses = nextProfile.equippedGlasses === item.id ? null : item.id;
      break;
    case 'accessory':
      nextProfile.equippedAccessory = nextProfile.equippedAccessory === item.id ? null : item.id;
      break;
    case 'banner':
      nextProfile.equippedBanner = item.id;
      break;
    case 'emote':
      nextProfile.equippedEmote = item.id;
      break;
  }

  return { ok: true, profile: nextProfile };
}

export interface ModeOutcomeCheck {
  finished: boolean;
  victory: boolean;
  headline: string;
}

export function evaluateModeOutcome(params: {
  mode: GameModeId;
  blueScore: number;
  redScore: number;
  scoreLimit: number;
  timeRemainingSec: number;
  playerAlive: boolean;
  aliveCount: number;
  nestHp: number;
  waveNumber: number;
  playerRaceFinished: boolean;
  playerRacePosition: number;
}): ModeOutcomeCheck {
  const {
    mode,
    blueScore,
    redScore,
    scoreLimit,
    timeRemainingSec,
    playerAlive,
    aliveCount,
    nestHp,
    waveNumber,
    playerRaceFinished,
    playerRacePosition,
  } = params;

  if (mode === 'capture_egg') {
    if (blueScore >= scoreLimit) {
      return { finished: true, victory: true, headline: 'ПОБЕДА! ВСЕ ЯЙЦА ДОСТАВЛЕНЫ!' };
    }
    if (redScore >= scoreLimit) {
      return { finished: true, victory: false, headline: 'ПОРАЖЕНИЕ! КРАСНЫЕ ОКАЗАЛИСЬ БЫСТРЕЕ.' };
    }
    if (timeRemainingSec <= 0) {
      const victory = blueScore >= redScore;
      return {
        finished: true,
        victory,
        headline: victory
          ? 'ВРЕМЯ ВЫШЛО — ПОБЕДА ПО ЗАХВАТАМ!'
          : 'ВРЕМЯ ВЫШЛО — ПРОТИВНИК ВПЕРЕДИ.',
      };
    }
  } else if (mode === 'team_deathmatch') {
    if (blueScore >= scoreLimit) {
      return { finished: true, victory: true, headline: 'ПОБЕДА! НЕБО ПОЛНОСТЬЮ ЗАЧИЩЕНО!' };
    }
    if (redScore >= scoreLimit) {
      return { finished: true, victory: false, headline: 'ПОРАЖЕНИЕ! ВРАГ НАБРАЛ ЛИМИТ ОЧКОВ.' };
    }
    if (timeRemainingSec <= 0) {
      const victory = blueScore >= redScore;
      return {
        finished: true,
        victory,
        headline: victory ? 'ПОБЕДА ПО ОЧКАМ!' : 'ПОРАЖЕНИЕ ПО ОЧКАМ!',
      };
    }
  } else if (mode === 'bird_royale') {
    if (!playerAlive) {
      return { finished: true, victory: false, headline: 'ВЫ ВЫБЫЛИ ИЗ КОРОЛЕВСКОЙ БИТВЫ.' };
    }
    if (aliveCount <= 1) {
      return { finished: true, victory: true, headline: 'КОРОЛЕВСКАЯ ПОБЕДА! ПОСЛЕДНЯЯ ПТИЦА В НЕБЕ!' };
    }
    if (timeRemainingSec <= 0) {
      return { finished: true, victory: true, headline: 'ВЫ ПЕРЕЖИЛИ БУРЮ!' };
    }
  } else if (mode === 'nest_defense') {
    if (nestHp <= 0) {
      return { finished: true, victory: false, headline: 'ГНЕЗДО РАЗРУШЕНО! КЛАДКА ПОТЕРЯНА.' };
    }
    if (waveNumber > scoreLimit || timeRemainingSec <= 0) {
      return { finished: true, victory: true, headline: 'ГНЕЗДО СПАСЕНО! ВСЕ ВОЛНЫ ОТБИТЫ!' };
    }
  } else if (mode === 'flight_race') {
    if (playerRaceFinished) {
      const victory = playerRacePosition <= 3;
      return {
        finished: true,
        victory,
        headline:
          playerRacePosition === 1
            ? 'ФИНИШ! ПЕРВОЕ МЕСТО В НЕБЕСНОЙ ГОНКЕ!'
            : `ФИНИШ! ВЫ ЗАНЯЛИ ${playerRacePosition}-Е МЕСТО!`,
      };
    }
    if (timeRemainingSec <= 0) {
      return { finished: true, victory: false, headline: 'ВРЕМЯ ГОНКИ ИСТЕКЛО!' };
    }
  }

  return { finished: false, victory: false, headline: '' };
}

export function applyBirdRoyaleSurvivorBonus<
  T extends { alive: boolean; isPlayer: boolean; score: number },
>(actors: T[], victory: boolean): void {
  const survivors = actors.filter((a) => a.alive);
  if (survivors.length === 1) {
    survivors[0].score += 700;
    return;
  }
  if (victory) {
    const player = actors.find((a) => a.isPlayer && a.alive);
    if (player) {
      player.score += 700;
    }
  }
}

export const MAX_FLIGHT_ALTITUDE = 185;

export function computePlayerVerticalInput(params: {
  baseAscendInput: number;
  wantsDive: boolean;
  cameraDeltaPitch: number;
}): { ascendInput: number; swipeTakeoff: boolean } {
  const { baseAscendInput, wantsDive, cameraDeltaPitch } = params;
  // Explicit climb/dive controls take full priority and never get dragged down by camera pitch.
  if (Math.abs(baseAscendInput) > 0.05 || wantsDive) {
    return {
      ascendInput: baseAscendInput,
      swipeTakeoff: baseAscendInput > 0.25,
    };
  }
  // Active vertical camera swipe steers climb/dive while dragging without post-release downward sink.
  if (Math.abs(cameraDeltaPitch) > 0.5) {
    const swipeAscend = Math.max(-0.65, Math.min(0.95, -cameraDeltaPitch * 0.055));
    return {
      ascendInput: swipeAscend,
      swipeTakeoff: cameraDeltaPitch < -3.0,
    };
  }
  return { ascendInput: 0, swipeTakeoff: false };
}

export function computeVerticalTargetVelocity(params: {
  ascendInput: number;
  wantsDive: boolean;
  forwardInput: number;
  posY: number;
  groundY: number;
  maxAltitude?: number;
}): { targetVy: number; isDiving: boolean; dampRate: number } {
  const {
    ascendInput,
    wantsDive,
    forwardInput,
    posY,
    groundY,
    maxAltitude = MAX_FLIGHT_ALTITUDE,
  } = params;

  const isDiving = wantsDive && posY > groundY + 3.0;
  if (isDiving) {
    return { targetVy: -26, isDiving: true, dampRate: 8 };
  }
  if (ascendInput > 0.05) {
    if (posY >= maxAltitude - 1.5) {
      return { targetVy: 0, isDiving: false, dampRate: 8 };
    }
    return {
      targetVy: 22 * Math.min(1.25, ascendInput),
      isDiving: false,
      dampRate: 9,
    };
  }
  if (ascendInput < -0.05) {
    return {
      targetVy: 16 * Math.max(-1.0, ascendInput),
      isDiving: false,
      dampRate: 7,
    };
  }
  return {
    targetVy: forwardInput > 0.15 ? 0 : -0.25,
    isDiving: false,
    dampRate: 6,
  };
}
