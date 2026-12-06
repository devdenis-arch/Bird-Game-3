import test from 'node:test';
import assert from 'node:assert/strict';
import { BIRDS, COSMETICS_CATALOG } from '../data/birds';
import { createDefaultProfile } from '../storage/persistence';
import {
  applyBirdRoyaleSurvivorBonus,
  applyMatchRewards,
  computeAttackDamage,
  computePlayerVerticalInput,
  computeVerticalTargetVelocity,
  deriveBirdPhysics,
  evaluateModeOutcome,
  MAX_FLIGHT_ALTITUDE,
  purchaseBird,
  purchaseOrEquipCosmetic,
  xpRequiredForLevel,
} from './rules';

test('deriveBirdPhysics scales speed and defense properly across classes', () => {
  const hummingbird = BIRDS.find((b) => b.id === 'hummingbird')!;
  const penguin = BIRDS.find((b) => b.id === 'penguin')!;

  const hPhys = deriveBirdPhysics(hummingbird.stats);
  const pPhys = deriveBirdPhysics(penguin.stats);

  assert.ok(hPhys.baseSpeed > pPhys.baseSpeed, 'Hummingbird must be faster than Penguin');
  assert.ok(pPhys.maxHp > hPhys.maxHp, 'Penguin tank must have more HP than Hummingbird');
  assert.ok(pPhys.damageReduction > hPhys.damageReduction);
});

test('computeAttackDamage applies dive speed bonus, red fury, and defense reduction', () => {
  const eagle = BIRDS.find((b) => b.id === 'eagle')!;
  const sparrow = BIRDS.find((b) => b.id === 'sparrow')!;

  const peck = computeAttackDamage({
    attackerStats: eagle.stats,
    defenderStats: sparrow.stats,
    attackType: 'peck',
    attackerSpeed: 18,
  });

  const fastDive = computeAttackDamage({
    attackerStats: eagle.stats,
    defenderStats: sparrow.stats,
    attackType: 'dive',
    attackerSpeed: 34,
    isRedFury: true,
  });

  assert.ok(fastDive.damage > peck.damage);
  assert.equal(fastDive.isCrit, true);
});

test('applyMatchRewards levels up player and updates quests', () => {
  const profile = createDefaultProfile();
  const res = applyMatchRewards(profile, {
    victory: true,
    kills: 5,
    captures: 2,
    mode: 'capture_egg',
  });

  assert.ok(res.xpEarned > 200);
  assert.ok(res.updatedProfile.level > 1);
  assert.equal(res.updatedProfile.totalWins, 1);
  assert.equal(res.updatedProfile.quests.find((q) => q.id === 'q_elim')?.current, 5);
  assert.equal(res.updatedProfile.quests.find((q) => q.id === 'q_capture')?.current, 2);
  assert.ok(xpRequiredForLevel(2) > xpRequiredForLevel(1));
});

test('purchaseBird and purchaseOrEquipCosmetic enforce currency checks', () => {
  const profile = createDefaultProfile();
  const shoebill = BIRDS.find((b) => b.id === 'shoebill')!;
  const purchaseOk = purchaseBird(profile, shoebill);
  assert.equal(purchaseOk.ok, true);
  assert.equal(purchaseOk.profile.selectedBird, 'shoebill');
  assert.equal(purchaseOk.profile.feathers, 0);

  const crown = COSMETICS_CATALOG.find((c) => c.id === 'hat_crown')!;
  const cannotAfford = purchaseOrEquipCosmetic(purchaseOk.profile, crown);
  assert.equal(cannotAfford.ok, false);
});

test('evaluateModeOutcome handles Capture the Egg, Royale, and Nest Defense', () => {
  const cteWin = evaluateModeOutcome({
    mode: 'capture_egg',
    blueScore: 3,
    redScore: 1,
    scoreLimit: 3,
    timeRemainingSec: 90,
    playerAlive: true,
    aliveCount: 10,
    nestHp: 100,
    waveNumber: 1,
    playerRaceFinished: false,
    playerRacePosition: 1,
  });
  assert.equal(cteWin.finished, true);
  assert.equal(cteWin.victory, true);

  const royaleLose = evaluateModeOutcome({
    mode: 'bird_royale',
    blueScore: 0,
    redScore: 0,
    scoreLimit: 1,
    timeRemainingSec: 120,
    playerAlive: false,
    aliveCount: 4,
    nestHp: 100,
    waveNumber: 1,
    playerRaceFinished: false,
    playerRacePosition: 1,
  });
  assert.equal(royaleLose.finished, true);
  assert.equal(royaleLose.victory, false);

  const nestLoss = evaluateModeOutcome({
    mode: 'nest_defense',
    blueScore: 0,
    redScore: 0,
    scoreLimit: 4,
    timeRemainingSec: 80,
    playerAlive: true,
    aliveCount: 6,
    nestHp: 0,
    waveNumber: 2,
    playerRaceFinished: false,
    playerRacePosition: 1,
  });
  assert.equal(nestLoss.finished, true);
  assert.equal(nestLoss.victory, false);
});

import * as THREE from 'three';
import { BotActorView, computeBotDecision } from './aiController';

test('AI bots target and attack other AI bots in Bird Royale', () => {
  const botA: BotActorView = {
    id: 'bot_1',
    team: 'neutral',
    pos: new THREE.Vector3(0, 14, 0),
    vel: new THREE.Vector3(0, 0, 18),
    yaw: 0,
    hp: 120,
    maxHp: 120,
    alive: true,
    hasEnemyEgg: false,
    personality: 'AGGRESSIVE',
    abilityCooldown: 0,
    attackCooldown: 0,
    confusedTimer: 0,
    shadowFlightTimer: 0,
    raceCheckpoint: 0,
  };
  const botB: BotActorView = {
    ...botA,
    id: 'bot_2',
    pos: new THREE.Vector3(2, 14, 5),
  };

  const decision = computeBotDecision(
    botA,
    [botA, botB],
    {
      mode: 'bird_royale',
      arenaRadius: 110,
      safeZoneRadius: 100,
      blueNestPos: new THREE.Vector3(-68, 0, 0),
      redNestPos: new THREE.Vector3(68, 0, 0),
      centerNestPos: new THREE.Vector3(0, 0, 0),
      blueEggPos: new THREE.Vector3(-68, 1, 0),
      redEggPos: new THREE.Vector3(68, 1, 0),
      blueEggState: 'at_base',
      redEggState: 'at_base',
      checkpoints: [],
      pickups: [],
      groundHeightAt: () => 0,
    },
    1.0,
  );

  assert.equal(decision.wantsAttack, true);
  assert.equal(decision.wantsAbility, true);
});

test('Bird Royale awards +700 bonus to the last survivor plus kill points while others keep only kill points', () => {
  const actors = [
    { alive: false, isPlayer: false, score: 200 },
    { alive: true, isPlayer: true, score: 100 },
    { alive: false, isPlayer: false, score: 100 },
  ];
  applyBirdRoyaleSurvivorBonus(actors, true);
  assert.equal(actors[0].score, 200);
  assert.equal(actors[1].score, 800);
  assert.equal(actors[2].score, 100);
});

test('vertical flight allows unobstructed high-altitude climb and level cruise without camera pitch drag', () => {
  const climbCmd = computePlayerVerticalInput({
    baseAscendInput: 1,
    wantsDive: false,
    cameraDeltaPitch: 12,
  });
  assert.equal(climbCmd.ascendInput, 1);
  assert.equal(climbCmd.swipeTakeoff, true);

  const climbVel = computeVerticalTargetVelocity({
    ascendInput: climbCmd.ascendInput,
    wantsDive: false,
    forwardInput: 1,
    posY: 45,
    groundY: 4,
  });
  assert.equal(climbVel.targetVy, 22);
  assert.equal(climbVel.isDiving, false);

  const levelCruise = computeVerticalTargetVelocity({
    ascendInput: 0,
    wantsDive: false,
    forwardInput: 1,
    posY: 70,
    groundY: 4,
  });
  assert.equal(levelCruise.targetVy, 0);

  const atCeiling = computeVerticalTargetVelocity({
    ascendInput: 1,
    wantsDive: false,
    forwardInput: 1,
    posY: MAX_FLIGHT_ALTITUDE,
    groundY: 4,
  });
  assert.equal(atCeiling.targetVy, 0);
});
