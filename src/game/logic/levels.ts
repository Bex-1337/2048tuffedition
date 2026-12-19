import type { LevelDef, LevelType, LevelModifier } from '../data/types';

export const LEVEL_MODIFIERS: Record<string, LevelModifier> = {
  small_board: { id: 'small_board', name: 'Теснота', description: 'Поле уменьшено до 3x3.', apply: 'board' },
  fewer_moves: { id: 'fewer_moves', name: 'Цейтнот', description: 'На 4 хода меньше.', apply: 'economy' },
  no_up: { id: 'no_up', name: 'Без подъёма', description: 'Движение вверх запрещено.', apply: 'rules' },
  more_blocked: { id: 'more_blocked', name: 'Завал', description: 'На поле больше заблокированных клеток.', apply: 'board' },
  greedy_chests: { id: 'greedy_chests', name: 'Жадные сундуки', description: 'Сундуки требуют большее число.', apply: 'economy' },
  unstable: { id: 'unstable', name: 'Нестабильность', description: 'После каждого хода случайная плитка может понизиться.', apply: 'rules' },
  fog: { id: 'fog', name: 'Туман', description: 'Новые плитки чаще мелкие (сложнее собирать).', apply: 'rules' },
  double_target: { id: 'double_target', name: 'Амбиция', description: 'Цель уровня выше на один шаг.', apply: 'economy' },
};

export function targetForLevel(levelIndex: number): number {
  // Level 1 -> 8, 2 -> 16, ... 9 -> 2048, 10 -> 4096
  return Math.pow(2, levelIndex + 2);
}

export function anteForLevel(levelIndex: number): number {
  return Math.floor((levelIndex - 1) / 3) + 1;
}

export function levelTypeFor(levelIndex: number): LevelType {
  const pos = ((levelIndex - 1) % 3) + 1; // 1,2,3 within ante
  if (pos === 2) return 'elite';
  if (pos === 3) return 'hard';
  return 'normal';
}

export function movesForLevel(levelIndex: number, type: LevelType): number {
  const base = 25 - Math.floor((levelIndex - 1) / 3) * 1; // slowly tighter
  const clamped = Math.max(14, base);
  if (type === 'elite') return clamped - 1;
  if (type === 'hard') return clamped - 2;
  return clamped;
}

export function rewardForLevel(type: LevelType, ante: number): number {
  const base = 8 + ante * 3;
  if (type === 'elite') return Math.round(base * 1.6);
  if (type === 'hard') return Math.round(base * 2.4);
  return base;
}

export function pickModifiers(type: LevelType, ante: number, rng: { pick<T>(a: T[]): T; int(a:number,b:number):number; shuffle<T>(a:T[]):T[] }): string[] {
  if (type === 'normal') return [];
  const pool = type === 'elite'
    ? ['fewer_moves', 'more_blocked', 'greedy_chests', 'fog']
    : ['small_board', 'fewer_moves', 'no_up', 'more_blocked', 'greedy_chests', 'unstable', 'double_target'];
  const count = type === 'elite' ? (ante >= 3 ? 2 : 1) : (ante >= 4 ? 2 : 1);
  return rng.shuffle(pool).slice(0, count);
}

export function buildLevel(levelIndex: number, rng: { pick<T>(a: T[]): T; int(a:number,b:number):number; shuffle<T>(a:T[]):T[] }): LevelDef {
  const type = levelTypeFor(levelIndex);
  const ante = anteForLevel(levelIndex);
  const modifiers = pickModifiers(type, ante, rng);
  let gridSize = 4;
  if (modifiers.includes('small_board')) gridSize = 3;
  let target = targetForLevel(levelIndex);
  if (modifiers.includes('double_target')) target = target * 2;
  let moves = movesForLevel(levelIndex, type);
  if (modifiers.includes('fewer_moves')) moves -= 4;
  if (gridSize === 3) moves += 4; // compensate small board a bit
  return {
    index: levelIndex,
    ante,
    type,
    target,
    moves: Math.max(8, moves),
    gridSize,
    modifiers,
    rewardGold: rewardForLevel(type, ante),
  };
}

export function levelTypeLabel(t: LevelType): string {
  if (t === 'normal') return 'Обычный';
  if (t === 'elite') return 'Элитный';
  return 'Сложный';
}
