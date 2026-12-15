import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyWorldSave,
  COMBAT_TUNING,
  createInitialWorld,
  equipItemAndSync,
  FIXED_DT,
  getQuestCompletedCount,
  INPUT_BUFFER_SECONDS,
  serializeWorldSave,
  setTimePhase,
  stepSimulation,
  stowSlotAndSync,
} from './simulation';
import { computeDerivedStats } from './inventory';
import { WORLD_CONSTANTS } from './worldLayout';
import type { SimInput } from './types';

function emptyInput(): SimInput {
  return {
    moveX: 0,
    moveZ: 0,
    blockHeld: false,
    bufferedAction: null,
    interactPressed: false,
  };
}

describe('Thornwake deterministic simulation engine', () => {
  it('contains zero Three.js or DOM imports in src/sim/', () => {
    const simDir = path.resolve(process.cwd(), 'src/sim');
    const files = fs.readdirSync(simDir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    for (const file of files) {
      const src = fs.readFileSync(path.join(simDir, file), 'utf8');
      expect(src).not.toMatch(/from\s+['"]three['"]/);
      expect(src).not.toMatch(/\b(document|window|HTMLElement)\b/);
    }
  });

  it('produces identical state across fixed 1/60s steps', () => {
    const w1 = createInitialWorld({ fixture: 'courtyard' });
    const w2 = createInitialWorld({ fixture: 'courtyard' });
    const i1 = emptyInput();
    const i2 = emptyInput();
    i1.moveX = 1;
    i1.moveZ = -1;
    i2.moveX = 1;
    i2.moveZ = -1;

    for (let k = 0; k < 45; k++) {
      stepSimulation(w1, i1, FIXED_DT);
      stepSimulation(w2, i2, FIXED_DT);
    }
    expect(w1.player.x).toBeCloseTo(w2.player.x, 8);
    expect(w1.player.z).toBeCloseTo(w2.player.z, 8);
    expect(w1.boss.x).toBeCloseTo(w2.boss.x, 8);
  });

  it('executes a 120ms buffered action on the exact first recovery completion frame', () => {
    const world = createInitialWorld({ fixture: 'courtyard' });
    const input = emptyInput();
    input.bufferedAction = { type: 'quick_cut', ttl: INPUT_BUFFER_SECONDS, dirX: 1, dirZ: 0 };

    stepSimulation(world, input, FIXED_DT);
    expect(world.player.action).toBe('quick_cut');
    expect(input.bufferedAction).toBeNull();

    // Advance until 50ms before quick_cut ends, then buffer heavy_strike
    const totalQuick =
      COMBAT_TUNING.QUICK_CUT_WINDUP + COMBAT_TUNING.QUICK_CUT_ACTIVE + COMBAT_TUNING.QUICK_CUT_RECOVERY;
    while (world.player.action === 'quick_cut' && world.player.actionTimer < totalQuick - 0.05) {
      stepSimulation(world, input, FIXED_DT);
    }

    input.bufferedAction = { type: 'heavy_strike', ttl: INPUT_BUFFER_SECONDS, dirX: 1, dirZ: 0 };
    // Step 0.07s -> quick_cut completes and buffered heavy_strike fires automatically
    for (let i = 0; i < 6; i++) {
      stepSimulation(world, input, FIXED_DT);
    }
    expect(world.player.action).toBe('heavy_strike');
  });

  it('grants dodge invulnerability frames against active boss sweep', () => {
    const world = createInitialWorld({ fixture: 'courtyard' });
    const input = emptyInput();
    // Position boss adjacent and mid-windup
    world.boss.x = world.player.x + 1.8;
    world.boss.z = world.player.z;
    world.boss.facingX = -1;
    world.boss.facingZ = 0;
    world.boss.action = 'windup_sweep';
    world.boss.actionTimer = 0.5;
    world.boss.actionDuration = 0.56;

    const startHp = world.player.hp;
    input.bufferedAction = { type: 'dodge', ttl: INPUT_BUFFER_SECONDS, dirX: 0, dirZ: 1 };

    for (let i = 0; i < 16; i++) {
      stepSimulation(world, input, FIXED_DT);
    }

    expect(world.player.hp).toBe(startHp);
    expect(world.stats.dodgesUsed).toBe(1);
  });

  it('staggers the Sentinel and awards Essence on a timed Parry', () => {
    const world = createInitialWorld({ fixture: 'courtyard' });
    const input = emptyInput();
    world.boss.x = world.player.x + 1.9;
    world.boss.z = world.player.z;
    world.boss.facingX = -1;
    world.boss.facingZ = 0;
    world.boss.action = 'active_sweep';
    world.boss.actionTimer = 0.02;
    world.boss.actionDuration = 0.16;
    world.boss.attackHitApplied = false;

    const startHp = world.player.hp;
    const startEssence = world.inventory.essence;
    input.bufferedAction = { type: 'parry', ttl: INPUT_BUFFER_SECONDS, dirX: 1, dirZ: 0 };

    stepSimulation(world, input, FIXED_DT);
    expect(world.boss.action).toBe('staggered');
    expect(world.player.hp).toBe(startHp);
    expect(world.stats.parriesLanded).toBe(1);
    expect(world.inventory.essence).toBe(startEssence + 35);
  });

  it('updates derived combat & vitality stats immediately when equipping or stowing items', () => {
    const world = createInitialWorld({ fixture: 'courtyard' });
    const baseStats = computeDerivedStats(world.inventory);
    expect(baseStats.maxHp).toBe(110);
    expect(baseStats.quickCutDamage).toBe(26);
    expect(baseStats.heavyStrikeDamage).toBe(49);

    // Stow Iron Longsword
    expect(stowSlotAndSync(world, 'weapon')).toBe(true);
    const unarmedStats = computeDerivedStats(world.inventory);
    expect(unarmedStats.quickCutDamage).toBe(8);
    expect(unarmedStats.heavyStrikeDamage).toBe(15);

    // Re-equip Iron Longsword & equip Amber Signet ring
    expect(equipItemAndSync(world, 'iron_longsword')).toBe(true);
    expect(equipItemAndSync(world, 'amber_ring')).toBe(true);
    const boosted = computeDerivedStats(world.inventory);
    expect(boosted.quickCutDamage).toBe(32);
    expect(boosted.heavyStrikeDamage).toBe(59);
  });

  it('allows passage through the courtyard stone arch onto the forest shrine path and completes 3/3 quest', () => {
    const world = createInitialWorld({ fixture: 'courtyard' });
    const input = emptyInput();

    // Move south through arch at x = -4, z = 14
    world.player.x = WORLD_CONSTANTS.ARCH_CENTER_X;
    world.player.z = 12.2;
    input.moveZ = 1;
    for (let i = 0; i < 45; i++) {
      stepSimulation(world, input, FIXED_DT);
    }
    expect(world.player.z).toBeGreaterThan(15.0);

    // 1/3: Rest at Pilgrim's Rest shrine
    input.moveZ = 0;
    world.player.x = WORLD_CONSTANTS.SHRINE_X;
    world.player.z = WORLD_CONSTANTS.SHRINE_Z - 2.0;
    world.player.hp = 40;
    world.player.sunflasks = 0;
    input.interactPressed = true;
    stepSimulation(world, input, FIXED_DT);
    expect(world.quest.shrineLit).toBe(true);
    expect(world.player.hp).toBe(world.player.maxHp);
    expect(world.player.sunflasks).toBe(3);
    expect(getQuestCompletedCount(world)).toBe(1);

    // 2/3: Slay Horned Sentinel with authoritative melee hit
    world.boss.hp = 10;
    world.player.x = world.boss.x - 1.6;
    world.player.z = world.boss.z;
    world.player.facingX = 1;
    world.player.facingZ = 0;
    input.bufferedAction = { type: 'quick_cut', ttl: INPUT_BUFFER_SECONDS, dirX: 1, dirZ: 0 };
    for (let i = 0; i < 12; i++) {
      stepSimulation(world, input, FIXED_DT);
    }
    expect(world.quest.sentinelSlain).toBe(true);
    expect(getQuestCompletedCount(world)).toBe(2);

    // 3/3: Claim Fallen Sun Crest at courtyard altar
    world.player.x = WORLD_CONSTANTS.ALTAR_X - 1.8;
    world.player.z = WORLD_CONSTANTS.ALTAR_Z;
    input.interactPressed = true;
    stepSimulation(world, input, FIXED_DT);
    expect(world.quest.altarClaimed).toBe(true);
    expect(getQuestCompletedCount(world)).toBe(3);
    expect(world.mode).toBe('victory');
    expect(world.modal).toBe('victory');
  });

  it('serializes, restores, and switches day/sunset/night phases deterministically', () => {
    const world = createInitialWorld({ fixture: 'courtyard' });
    setTimePhase(world, 'sunset');
    expect(world.dayTime).toBeCloseTo(0.56, 3);
    world.quest.shrineLit = true;
    world.inventory.essence = 925;

    const json = serializeWorldSave(world);
    const fresh = createInitialWorld({ fixture: 'courtyard' });
    expect(applyWorldSave(fresh, json)).toBe(true);
    expect(fresh.quest.shrineLit).toBe(true);
    expect(fresh.inventory.essence).toBe(925);
    expect(fresh.dayTime).toBeCloseTo(0.56, 3);
  });

  it('supports analog partial thumbstick movement and simultaneous shield block', () => {
    const half = createInitialWorld({ fixture: 'courtyard' });
    const full = createInitialWorld({ fixture: 'courtyard' });
    const halfInput = { ...emptyInput(), moveX: 0.5, moveZ: 0 };
    const fullInput = { ...emptyInput(), moveX: 1.0, moveZ: 0 };

    for (let i = 0; i < 10; i++) {
      stepSimulation(half, halfInput, FIXED_DT);
      stepSimulation(full, fullInput, FIXED_DT);
    }

    const halfDist = half.player.distanceMoved;
    const fullDist = full.player.distanceMoved;
    expect(halfDist).toBeGreaterThan(0.2);
    expect(halfDist).toBeCloseTo(fullDist * 0.5, 2);

    // Block + move simultaneously slows stride and sets block action
    const blocking = createInitialWorld({ fixture: 'courtyard' });
    const blockMoveInput = { ...emptyInput(), moveX: 1.0, moveZ: 0, blockHeld: true };
    for (let i = 0; i < 10; i++) {
      stepSimulation(blocking, blockMoveInput, FIXED_DT);
    }
    expect(blocking.player.action).toBe('block');
    expect(blocking.player.distanceMoved).toBeLessThan(fullDist * 0.65);
  });
});
