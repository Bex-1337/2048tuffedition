export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export const RARITY_ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
export const RARITY_COLORS: Record<Rarity, number> = {
  common: 0x9aa0a6,
  rare: 0x4da3ff,
  epic: 0xb06cff,
  legendary: 0xffc857,
};
export const RARITY_CSS: Record<Rarity, string> = {
  common: '#9aa0a6',
  rare: '#4da3ff',
  epic: '#b06cff',
  legendary: '#ffc857',
};
export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Обычный',
  rare: 'Редкий',
  epic: 'Эпический',
  legendary: 'Легендарный',
};

export type Dir = 'up' | 'down' | 'left' | 'right';

export interface Tile {
  id: number;
  value: number;
  row: number;
  col: number;
  mergedFrom?: boolean;
  isNew?: boolean;
}

export interface Chest {
  id: number;
  row: number;
  col: number;
  requiredValue: number;
  rarity: Rarity;
  kind: ChestKind;
  modifiers: ChestModifier[];
  opened: boolean;
}

export type ChestKind =
  | 'normal'
  | 'explosive'
  | 'golden'
  | 'cursed'
  | 'mimic'
  | 'double'
  | 'unstable'
  | 'lucky'
  | 'greedy';

export type ChestModifier = 'armored' | 'volatile' | 'blessed';

export type CellKind = 'empty' | 'blocked' | 'hazard' | 'bonus';

export interface Cell {
  kind: CellKind;
  bonusKind?: 'coin' | 'move';
}

export type LevelType = 'normal' | 'elite' | 'hard';

export interface LevelModifier {
  id: string;
  name: string;
  description: string;
  apply: 'board' | 'rules' | 'economy';
}

export interface LevelDef {
  index: number; // 1-based overall
  ante: number;
  type: LevelType;
  target: number;
  moves: number;
  gridSize: number;
  modifiers: string[]; // modifier ids
  rewardGold: number;
}

export type ItemType = 'passive' | 'active';

export interface ItemEffectContext {
  // markers for GameState to interpret; effects are applied by id in GameState
}

export interface ItemDef {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  type: ItemType;
  cooldown?: number; // for active, in moves
  icon: string; // emoji/icon char for now
}

export interface OwnedItem {
  defId: string;
  cooldownLeft: number; // for active
}

export interface SynergyDef {
  id: string;
  name: string;
  description: string;
  requires: string[]; // item ids (all must be owned)
  effectId: string;
}

export interface PendingReward {
  gold: number;
  choices: ItemDef[];
  source: LevelType;
}

export interface RunStats {
  maxTile: number;
  merges: number;
  chestsOpened: number;
  itemsGained: number;
  goldEarned: number;
  levelsCleared: number;
  synergiesFound: number;
}

export interface MetaProgress {
  coins: number;
  totalRuns: number;
  bestAnte: number;
  bestTile: number;
  unlockedItems: string[]; // item ids
  achievements: string[];
  unlocks: string[]; // generic unlock flags
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  check: (meta: MetaProgress, run: RunStats, stateSnapshot: { ante: number }) => boolean;
}
