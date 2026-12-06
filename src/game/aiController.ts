import * as THREE from 'three';
import { AIPersonality, GameModeId, Team } from '../types/game';

export interface BotActorView {
  id: string;
  team: Team;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  hasEnemyEgg: boolean;
  personality: AIPersonality;
  abilityCooldown: number;
  attackCooldown: number;
  confusedTimer: number;
  shadowFlightTimer: number;
  raceCheckpoint: number;
}

export interface AIWorldContext {
  mode: GameModeId;
  arenaRadius: number;
  safeZoneRadius: number;
  blueNestPos: THREE.Vector3;
  redNestPos: THREE.Vector3;
  centerNestPos: THREE.Vector3;
  blueEggPos: THREE.Vector3;
  redEggPos: THREE.Vector3;
  blueEggState: 'at_base' | 'carried' | 'dropped';
  redEggState: 'at_base' | 'carried' | 'dropped';
  checkpoints: THREE.Vector3[];
  pickups: { pos: THREE.Vector3; active: boolean }[];
  groundHeightAt: (x: number, z: number) => number;
}

export interface AIDecision {
  turnInput: number; // -1..1
  pitchTargetY: number;
  wantsBoost: boolean;
  wantsAttack: boolean;
  wantsAbility: boolean;
  wantsInteract: boolean;
}

const _toTarget = new THREE.Vector3();

export function computeBotDecision(
  bot: BotActorView,
  allActors: BotActorView[],
  ctx: AIWorldContext,
  time: number,
): AIDecision {
  const decision: AIDecision = {
    turnInput: 0,
    pitchTargetY: ctx.groundHeightAt(bot.pos.x, bot.pos.z) + 12,
    wantsBoost: false,
    wantsAttack: false,
    wantsAbility: false,
    wantsInteract: false,
  };

  if (!bot.alive) return decision;

  // Confused by Parrot's Voice Mimic
  if (bot.confusedTimer > 0) {
    decision.turnInput = Math.sin(time * 8 + bot.pos.x) > 0 ? 1 : -1;
    decision.pitchTargetY = ctx.groundHeightAt(bot.pos.x, bot.pos.z) + 16;
    return decision;
  }

  let targetPos = new THREE.Vector3(0, 14, 0);
  let enemyTarget: BotActorView | null = null;
  let nearestEnemyDist = Infinity;

  for (const other of allActors) {
    if (!other.alive || other.id === bot.id) continue;
    if (ctx.mode !== 'bird_royale' && ctx.mode !== 'flight_race' && other.team === bot.team) {
      continue;
    }
    if (other.shadowFlightTimer > 0) continue;
    const d = bot.pos.distanceTo(other.pos);
    if (d < nearestEnemyDist) {
      nearestEnemyDist = d;
      enemyTarget = other;
    }
  }

  // Mode-specific objective routing
  if (ctx.mode === 'flight_race') {
    const cp = ctx.checkpoints[bot.raceCheckpoint % ctx.checkpoints.length];
    if (cp) {
      targetPos.copy(cp);
      decision.wantsBoost = bot.pos.distanceTo(cp) > 18;
    }
    if (enemyTarget && nearestEnemyDist < 7.0 && bot.attackCooldown <= 0) {
      decision.wantsAttack = true;
    }
  } else if (ctx.mode === 'capture_egg') {
    const ownNest = bot.team === 'blue' ? ctx.blueNestPos : ctx.redNestPos;
    const enemyEggPos = bot.team === 'blue' ? ctx.redEggPos : ctx.blueEggPos;
    const enemyEggState = bot.team === 'blue' ? ctx.redEggState : ctx.blueEggState;
    const ownEggPos = bot.team === 'blue' ? ctx.blueEggPos : ctx.redEggPos;
    const ownEggState = bot.team === 'blue' ? ctx.blueEggState : ctx.redEggState;

    if (bot.hasEnemyEgg) {
      targetPos.copy(ownNest);
      targetPos.y += 4;
      decision.wantsBoost = true;
      if (bot.abilityCooldown <= 0 && nearestEnemyDist < 16) {
        decision.wantsAbility = true;
      }
    } else if (enemyTarget && nearestEnemyDist < 24) {
      // Actively dogfight nearby enemies (both bots and player)
      targetPos.copy(enemyTarget.pos);
      decision.wantsBoost = nearestEnemyDist > 12;
    } else if (ownEggState === 'dropped' && bot.pos.distanceTo(ownEggPos) < 42) {
      targetPos.copy(ownEggPos);
      decision.wantsInteract = bot.pos.distanceTo(ownEggPos) < 5.5;
    } else if (
      bot.personality === 'SCOUT' ||
      (enemyEggState !== 'carried' && bot.personality !== 'DEFENSIVE')
    ) {
      targetPos.copy(enemyEggPos);
      targetPos.y += 2;
      decision.wantsInteract = bot.pos.distanceTo(enemyEggPos) < 5.5;
      decision.wantsBoost = bot.pos.distanceTo(enemyEggPos) > 22;
    } else if (bot.personality === 'DEFENSIVE') {
      const carrier = allActors.find(
        (a) => a.alive && a.team !== bot.team && a.hasEnemyEgg,
      );
      if (carrier) {
        targetPos.copy(carrier.pos);
        decision.wantsBoost = true;
      } else {
        const patrolAngle = time * 0.6 + (bot.id.charCodeAt(0) % 5);
        targetPos.set(
          ownNest.x + Math.cos(patrolAngle) * 18,
          ownNest.y + 11,
          ownNest.z + Math.sin(patrolAngle) * 18,
        );
      }
    } else if (enemyTarget) {
      targetPos.copy(enemyTarget.pos);
    }
  } else if (ctx.mode === 'nest_defense') {
    if (bot.team === 'red') {
      if (enemyTarget && nearestEnemyDist < 22) {
        targetPos.copy(enemyTarget.pos);
      } else {
        targetPos.copy(ctx.centerNestPos);
        targetPos.y += 3;
      }
    } else {
      if (enemyTarget) {
        targetPos.copy(enemyTarget.pos);
        decision.wantsBoost = nearestEnemyDist > 18;
      } else {
        const patrolAngle = time * 0.8 + bot.pos.z * 0.1;
        targetPos.set(
          ctx.centerNestPos.x + Math.cos(patrolAngle) * 16,
          ctx.centerNestPos.y + 11,
          ctx.centerNestPos.z + Math.sin(patrolAngle) * 16,
        );
      }
    }
  } else if (ctx.mode === 'bird_royale') {
    const distFromCenter = Math.hypot(bot.pos.x, bot.pos.z);
    if (distFromCenter > ctx.safeZoneRadius * 0.84) {
      targetPos.set(0, 16, 0);
      decision.wantsBoost = true;
    } else if (bot.hp < bot.maxHp * 0.35) {
      const nearPickup = ctx.pickups.find(
        (p) => p.active && p.pos.distanceTo(bot.pos) < 35,
      );
      if (nearPickup) {
        targetPos.copy(nearPickup.pos);
        decision.wantsBoost = true;
      } else if (enemyTarget) {
        targetPos.copy(enemyTarget.pos);
      }
    } else if (enemyTarget) {
      targetPos.copy(enemyTarget.pos);
      decision.wantsBoost = nearestEnemyDist > 16;
    }
  } else {
    // Team Deathmatch: bots aggressively hunt nearest enemy bot or player
    if (enemyTarget) {
      targetPos.copy(enemyTarget.pos);
      decision.wantsBoost = nearestEnemyDist > 16;
    }
  }

  // Keep inside arena boundary smoothly
  const distArena = Math.hypot(bot.pos.x, bot.pos.z);
  if (distArena > ctx.arenaRadius * 0.88) {
    targetPos.set(0, 16, 0);
  }

  // Compute steering yaw toward targetPos
  _toTarget.copy(targetPos).sub(bot.pos);
  const desiredYaw = Math.atan2(_toTarget.x, _toTarget.z);
  let diff = desiredYaw - bot.yaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  decision.turnInput = THREE.MathUtils.clamp(diff * 2.8, -1, 1);
  const minSafeAlt = ctx.groundHeightAt(bot.pos.x, bot.pos.z) + 5.5;
  decision.pitchTargetY = Math.max(minSafeAlt, targetPos.y);

  // Combat triggers (matched with melee hit range)
  if (enemyTarget && ctx.mode !== 'flight_race') {
    if (nearestEnemyDist < 7.4 && bot.attackCooldown <= 0) {
      decision.wantsAttack = true;
    }
    if (nearestEnemyDist < 18 && bot.abilityCooldown <= 0) {
      decision.wantsAbility = true;
    }
  }

  return decision;
}
