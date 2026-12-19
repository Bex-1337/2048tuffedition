import type { Chest, Rarity, ChestKind, ChestModifier, LevelType } from '../data/types';
import { RNG } from './rng';

let chestIdCounter = 1;
export function resetChestIds() { chestIdCounter = 1; }

export function rarityRoll(rng: RNG, ante: number, luckBonus: number, levelType: LevelType): Rarity {
  // base weights
  let wCommon = 60;
  let wRare = 28;
  let wEpic = 10;
  let wLegendary = 2;
  // ante scaling
  wRare += ante * 2;
  wEpic += ante * 1.5;
  wLegendary += Math.max(0, ante - 1) * 0.8;
  wCommon -= ante * 3;
  // level type
  if (levelType === 'elite') { wRare += 8; wEpic += 5; wLegendary += 2; wCommon -= 15; }
  if (levelType === 'hard') { wRare += 10; wEpic += 8; wLegendary += 4; wCommon -= 22; }
  // luck
  wRare += luckBonus * 8;
  wEpic += luckBonus * 5;
  wLegendary += luckBonus * 2;
  wCommon -= luckBonus * 15;
  wCommon = Math.max(5, wCommon);
  const total = wCommon + wRare + wEpic + wLegendary;
  const roll = rng.next() * total;
  if (roll < wLegendary) return 'legendary';
  if (roll < wLegendary + wEpic) return 'epic';
  if (roll < wLegendary + wEpic + wRare) return 'rare';
  return 'common';
}

export function chestKindFor(rarity: Rarity, rng: RNG): ChestKind {
  const roll = rng.next();
  if (rarity === 'legendary') {
    if (roll < 0.25) return 'double';
    if (roll < 0.45) return 'golden';
    if (roll < 0.60) return 'lucky';
    if (roll < 0.75) return 'greedy';
    return 'normal';
  }
  if (rarity === 'epic') {
    if (roll < 0.20) return 'golden';
    if (roll < 0.35) return 'double';
    if (roll < 0.48) return 'unstable';
    if (roll < 0.58) return 'cursed';
    if (roll < 0.68) return 'lucky';
    return 'normal';
  }
  if (rarity === 'rare') {
    if (roll < 0.15) return 'golden';
    if (roll < 0.28) return 'explosive';
    if (roll < 0.38) return 'unstable';
    if (roll < 0.46) return 'mimic';
    return 'normal';
  }
  // common
  if (roll < 0.12) return 'explosive';
  if (roll < 0.20) return 'mimic';
  if (roll < 0.28) return 'unstable';
  return 'normal';
}

export function requiredValueFor(rarity: Rarity, ante: number, rng: RNG, greedy = false): number {
  // base by rarity
  const base = {
    common: 16,
    rare: 32,
    epic: 64,
    legendary: 128,
  }[rarity];
  const anteBonus = Math.max(0, ante - 2) * 8; // later antes ask for more
  let v = base + anteBonus;
  // small random bump
  if (rng.chance(0.25)) v *= 2;
  if (greedy) v *= 2;
  // clamp to sensible range
  const cap = Math.pow(2, 10 + Math.min(4, ante)); // up to 16384 late
  return Math.min(v, cap);
}

export function rollChestModifiers(rng: RNG, rarity: Rarity): ChestModifier[] {
  const mods: ChestModifier[] = [];
  const count = rng.chance(rarity === 'legendary' ? 0.7 : rarity === 'epic' ? 0.45 : 0.2) ? (rng.chance(0.3) ? 2 : 1) : 0;
  const pool: ChestModifier[] = ['armored', 'volatile', 'blessed'];
  const shuffled = rng.shuffle(pool);
  for (let i = 0; i < count; i++) mods.push(shuffled[i]);
  return mods;
}

export function createChest(
  row: number,
  col: number,
  rng: RNG,
  ante: number,
  luckBonus: number,
  levelType: LevelType,
  forceRarity?: Rarity,
): Chest {
  const rarity = forceRarity ?? rarityRoll(rng, ante, luckBonus, levelType);
  const kind = chestKindFor(rarity, rng);
  const requiredValue = requiredValueFor(rarity, ante, rng, kind === 'greedy');
  const modifiers = rollChestModifiers(rng, rarity);
  return {
    id: chestIdCounter++,
    row, col, requiredValue, rarity, kind, modifiers, opened: false,
  };
}

export function chestKindLabel(kind: ChestKind): string {
  const map: Record<ChestKind, string> = {
    normal: 'Обычный',
    explosive: 'Взрывной',
    golden: 'Золотой',
    cursed: 'Проклятый',
    mimic: 'Мимик',
    double: 'Двойной',
    unstable: 'Нестабильный',
    lucky: 'Удачливый',
    greedy: 'Жадности',
  };
  return map[kind];
}
