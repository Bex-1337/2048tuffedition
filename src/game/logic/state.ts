import { RNG } from './rng';
import { GridModel, type MoveResult } from './grid';
import { buildLevel } from './levels';
import { createChest, resetChestIds } from './chest';
import { ITEMS, getItem } from '../data/items';
import { SYNERGIES } from '../data/synergies';
import type {
  LevelDef, OwnedItem, ItemDef, RunStats, PendingReward, Rarity, Dir,
  Chest, MetaProgress, LevelType,
} from '../data/types';

export interface MoveOutcome {
  result: MoveResult;
  levelCleared: boolean;
  gameOver: boolean;
  openedChests: ChestOpenResult[];
  messages: string[];
  movesSpent: number;
}

export interface ChestOpenResult {
  chest: Chest;
  gold: number;
  item?: ItemDef;
  extraItem?: ItemDef;
  message: string;
  mimic?: boolean;
}

export interface UseItemResult {
  ok: boolean;
  message: string;
  needsTarget?: 'tile';
}

interface UndoSnapshot {
  tiles: ReturnType<GridModel['cloneTiles']>;
  chests: Chest[];
  movesLeft: number;
  gold: number;
  scoreStats: RunStats;
  cells: GridModel['cells'];
}

const DEFAULT_META: MetaProgress = {
  coins: 0,
  totalRuns: 0,
  bestAnte: 1,
  bestTile: 2,
  unlockedItems: ITEMS.map(i => i.id),
  achievements: [],
  unlocks: [],
};

function freshStats(): RunStats {
  return { maxTile: 2, merges: 0, chestsOpened: 0, itemsGained: 0, goldEarned: 0, levelsCleared: 0, synergiesFound: 0 };
}

export class GameState {
  rng: RNG;
  level!: LevelDef;
  grid!: GridModel;
  movesLeft = 0;
  gold = 0;
  passiveItems: OwnedItem[] = [];
  activeItems: OwnedItem[] = [];
  maxActiveSlots = 2;
  stats: RunStats;
  pendingReward: PendingReward | null = null;
  runOver = false;
  runWon = false;
  messages: string[] = [];
  meta: MetaProgress;
  goldenHeartUsed = false;
  battery128UsedThisLevel = false;
  goldenTouchArmed = false;
  freezeHazardsMoves = 0;
  bannedDir: Dir | null = null;
  private undoSnapshot: UndoSnapshot | null = null;
  targetingItemId: string | null = null;
  activeSynergies: string[] = [];
  legendaryChestOpenedThisRun = false;
  shopBonusMovesNextLevel = 0;

  constructor(meta?: MetaProgress, seed?: number) {
    this.rng = new RNG(seed);
    this.meta = meta ? JSON.parse(JSON.stringify(meta)) : JSON.parse(JSON.stringify(DEFAULT_META));
    this.stats = freshStats();
  }

  static loadMeta(): MetaProgress {
    try {
      const raw = localStorage.getItem('rogue2048_meta');
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT_META));
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_META, ...parsed, unlockedItems: parsed.unlockedItems?.length ? parsed.unlockedItems : DEFAULT_META.unlockedItems };
    } catch {
      return JSON.parse(JSON.stringify(DEFAULT_META));
    }
  }

  static saveMeta(meta: MetaProgress) {
    localStorage.setItem('rogue2048_meta', JSON.stringify(meta));
  }

  startRun() {
    this.rng = new RNG();
    resetChestIds();
    this.gold = 0;
    this.passiveItems = [];
    this.activeItems = [];
    this.maxActiveSlots = 2;
    this.stats = freshStats();
    this.pendingReward = null;
    this.runOver = false;
    this.runWon = false;
    this.messages = [];
    this.goldenHeartUsed = false;
    this.battery128UsedThisLevel = false;
    this.goldenTouchArmed = false;
    this.freezeHazardsMoves = 0;
    this.undoSnapshot = null;
    this.targetingItemId = null;
    this.activeSynergies = [];
    this.legendaryChestOpenedThisRun = false;
    this.shopBonusMovesNextLevel = 0;
    this.meta.totalRuns = (this.meta.totalRuns || 0) + 1;
    this.startLevel(1);
  }

  startLevel(index: number) {
    this.level = buildLevel(index, this.rng);
    this.bannedDir = this.level.modifiers.includes('no_up') ? 'up' : null;
    this.grid = new GridModel(this.level.gridSize, this.rng);
    this.movesLeft = this.level.moves;
    this.battery128UsedThisLevel = false;
    this.freezeHazardsMoves = 0;
    this.undoSnapshot = null;
    this.pendingReward = null;
    this.targetingItemId = null;

    if (this.hasPassive('clock')) this.movesLeft += 3;
    if (this.hasSynergyEffect('synergy_extra_move')) this.movesLeft += 1;
    if (this.hasPassive('cursed_crown')) this.movesLeft -= 2;
    if (this.hasSynergyEffect('synergy_greed')) this.movesLeft -= 1;
    this.movesLeft = Math.max(5, this.movesLeft + this.shopBonusMovesNextLevel);
    this.shopBonusMovesNextLevel = 0;

    this.setupSpecialCells();
    this.grid.spawnInitial(2, this.spawnHighBonus());

    const chestCount = this.level.type === 'normal' ? 1 : 2;
    for (let i = 0; i < chestCount; i++) this.spawnChest();

    if (this.hasPassive('chaos_heart')) {
      const buff = this.rng.pick(['gold', 'moves', 'chest'] as const);
      if (buff === 'gold') { this.gold += 5; this.messages.push('Сердце хаоса: +5 золота.'); }
      else if (buff === 'moves') { this.movesLeft += 2; this.messages.push('Сердце хаоса: +2 хода.'); }
      else { this.spawnChest(undefined, 'rare'); this.messages.push('Сердце хаоса: редкий сундук!'); }
    }
  }

  private setupSpecialCells() {
    const g = this.grid;
    const modCount = this.level.modifiers.includes('more_blocked') ? (g.size === 3 ? 1 : 2) : (this.level.type === 'hard' ? 1 : 0);
    const cells = this.shuffledEmptyCells();
    let placed = 0;
    for (const cell of cells) {
      if (placed >= modCount) break;
      if (cell.r === Math.floor(g.size / 2) && cell.c === Math.floor(g.size / 2)) continue;
      g.cells[cell.r][cell.c] = { kind: 'blocked' };
      placed++;
    }
    if (this.freezeHazardsMoves <= 0 && !this.hasPassive('slower')) {
      if (this.level.type === 'hard') {
        for (const cell of this.shuffledEmptyCells()) {
          if (g.cells[cell.r][cell.c].kind === 'empty') { g.cells[cell.r][cell.c] = { kind: 'hazard' }; break; }
        }
      } else if (this.level.type === 'elite' && this.rng.chance(0.35)) {
        for (const cell of this.shuffledEmptyCells()) {
          if (g.cells[cell.r][cell.c].kind === 'empty') { g.cells[cell.r][cell.c] = { kind: 'hazard' }; break; }
        }
      }
    }
  }

  private shuffledEmptyCells(): Array<{r:number;c:number}> {
    const out: Array<{r:number;c:number}> = [];
    for (let r = 0; r < this.grid.size; r++) for (let c = 0; c < this.grid.size; c++) out.push({ r, c });
    return this.rng.shuffle(out);
  }

  hasPassive(id: string): boolean { return this.passiveItems.some(i => i.defId === id); }
  hasActive(id: string): boolean { return this.activeItems.some(i => i.defId === id); }
  hasItem(id: string): boolean { return this.hasPassive(id) || this.hasActive(id); }

  hasSynergyEffect(effectId: string): boolean {
    return this.activeSynergies.some(sid => {
      const def = SYNERGIES.find(s => s.id === sid);
      return def?.effectId === effectId;
    });
  }

  luckBonus(): number {
    let b = 0;
    if (this.hasPassive('lucky_coin')) b += 1;
    if (this.hasPassive('clover')) b += 0.5;
    if (this.hasPassive('chaos_heart')) b += 0.5;
    if (this.hasSynergyEffect('synergy_luck_magnet')) b += 1.5;
    return b;
  }

  spawnHighBonus(): number {
    let b = 0;
    if (this.hasPassive('math_genius')) b += 0.12;
    return b;
  }

  private spawnChest(forceValue?: number, forceRarity?: Rarity) {
    const empties = this.grid.emptyCells().filter(p => !(p.r === Math.floor(this.grid.size / 2) && p.c === Math.floor(this.grid.size / 2) && this.grid.tiles.length === 0));
    if (empties.length === 0) return;
    const cell = this.rng.pick(empties);
    const chest = createChest(cell.r, cell.c, this.rng, this.level.ante, this.luckBonus(), this.level.type, forceRarity);
    if (forceValue) chest.requiredValue = forceValue;
    if (this.level.modifiers.includes('greedy_chests')) chest.requiredValue = Math.min(chest.requiredValue * 2, 4096);
    this.grid.placeChest(chest);
  }

  snapshotForUndo() {
    this.undoSnapshot = {
      tiles: this.grid.cloneTiles(),
      chests: JSON.parse(JSON.stringify(this.grid.chests)),
      movesLeft: this.movesLeft,
      gold: this.gold,
      scoreStats: { ...this.stats },
      cells: JSON.parse(JSON.stringify(this.grid.cells)),
    };
  }

  undo(): boolean {
    if (!this.undoSnapshot) return false;
    this.grid.tiles = this.undoSnapshot.tiles.map(t => ({ ...t }));
    this.grid.chests = JSON.parse(JSON.stringify(this.undoSnapshot.chests));
    this.grid.cells = JSON.parse(JSON.stringify(this.undoSnapshot.cells));
    this.movesLeft = this.undoSnapshot.movesLeft;
    this.gold = this.undoSnapshot.gold;
    this.stats = { ...this.undoSnapshot.scoreStats };
    this.undoSnapshot = null;
    return true;
  }

  canMoveDir(dir: Dir): boolean {
    if (this.runOver || this.pendingReward) return false;
    if (this.bannedDir && dir === this.bannedDir) return false;
    return this.movesLeft > 0;
  }

  move(dir: Dir): MoveOutcome {
    const out: MoveOutcome = {
      result: { moved: false, merges: 0, gainedScore: 0, spawned: null, openedChests: [], movedTiles: [], newMax: this.grid.maxTile() },
      levelCleared: false, gameOver: false, openedChests: [], messages: [], movesSpent: 0,
    };
    if (!this.canMoveDir(dir)) {
      if (this.bannedDir && dir === this.bannedDir) out.messages.push('Это направление запрещено модификатором!');
      return out;
    }

    this.snapshotForUndo();
    const result = this.grid.move(dir, { preferHigh: this.spawnHighBonus(), magnet: this.hasPassive('magnet'), spawn: true });
    out.result = result;
    if (!result.moved) { this.undoSnapshot = null; return out; }

    let moveCost = 1;
    if (this.hasPassive('calculator')) {
      const totalMergesAfter = this.stats.merges + result.merges;
      const before = Math.floor(this.stats.merges / 5);
      const after = Math.floor(totalMergesAfter / 5);
      if (after > before && result.merges > 0) { moveCost = 0; out.messages.push('Калькулятор: ход бесплатный!'); }
    }
    if (this.hasPassive('infinity') && this.rng.chance(0.05)) {
      moveCost = 0; this.gold += 2; out.messages.push('Бесконечность: ход не потрачен, +2 золота!');
    }
    this.movesLeft -= moveCost;
    out.movesSpent = moveCost;

    this.stats.merges += result.merges;
    if (result.newMax > this.stats.maxTile) this.stats.maxTile = result.newMax;

    if (!this.battery128UsedThisLevel && this.hasPassive('battery') && result.merges > 0) {
      const made128 = this.grid.tiles.some(t => t.value === 128);
      if (made128) { this.battery128UsedThisLevel = true; this.movesLeft += 1; out.messages.push('Батарейка: +1 ход за 128!'); }
    }

    if (this.hasPassive('doubler') && result.merges > 0) {
      const chance = this.hasSynergyEffect('synergy_double_genius') ? 0.22 : 0.10;
      if (this.rng.chance(chance)) {
        const bonus = this.rng.chance(0.5) ? 4 : 2;
        const t = this.grid.addSpecificTile(bonus);
        if (t) out.messages.push('Двойник: бонусная плитка!');
      }
    }

    if (this.level.modifiers.includes('unstable') && this.rng.chance(0.2)) {
      const target = this.grid.randomTile(t => t.value >= 8 && t.value <= 256);
      if (target) { target.value = Math.max(2, target.value / 2); out.messages.push('Нестабильность: плитка ослабла!'); }
    }

    if (this.hasPassive('black_hole') && this.stats.merges > 0 && this.stats.merges % 8 === 0) {
      const target = this.grid.randomTile(t => t.value <= 32);
      if (target) { this.grid.removeTile(target.id); this.gold += 1; out.messages.push('Чёрная дыра: -плитка, +1 золото.'); }
    }

    if (this.freezeHazardsMoves > 0) this.freezeHazardsMoves--;

    // hazard trigger
    for (const t of this.grid.tiles) {
      const cell = this.grid.cells[t.row]?.[t.col];
      if (cell && cell.kind === 'hazard') {
        this.movesLeft = Math.max(0, this.movesLeft - 1);
        cell.kind = 'empty';
        out.messages.push('Опасная клетка: -1 ход!');
        break;
      }
    }

    for (const chest of result.openedChests) {
      const opened = this.resolveChest(chest);
      out.openedChests.push(opened);
      out.messages.push(opened.message);
    }

    if (this.grid.maxTile() >= this.level.target) {
      out.levelCleared = true;
      this.stats.levelsCleared++;
      this.pendingReward = this.buildReward(this.level.type);
      this.checkSynergies();
      this.maybeUnlockMeta();
    }

    if (!out.levelCleared && this.grid.chests.filter(c => !c.opened).length === 0) {
      if (this.rng.chance(0.45) || this.hasPassive('clover')) this.spawnChest();
    }

    if (!out.levelCleared && this.movesLeft <= 0) {
      if (this.hasPassive('golden_heart') && !this.goldenHeartUsed) {
        this.goldenHeartUsed = true;
        this.movesLeft += 5;
        out.messages.push('Золотое сердце спасло забег! +5 ходов.');
      } else {
        out.gameOver = true;
        this.runOver = true;
        this.finalizeRun();
      }
    }

    if (!out.levelCleared && !out.gameOver && !this.grid.canMove()) {
      this.grid.shuffleTiles();
      out.messages.push('Тупик — плитки перемешаны!');
    }

    return out;
  }

  // ---- chests / rewards / items ----

  resolveChest(chest: Chest): ChestOpenResult {
    this.stats.chestsOpened++;
    if (chest.rarity === 'legendary') this.legendaryChestOpenedThisRun = true;

    const res: ChestOpenResult = { chest, gold: 0, message: '' };

    if (chest.kind === 'mimic') {
      // trap: lose moves / spawn hazard
      const penalty = this.rng.chance(0.5) ? 'moves' : 'hazard';
      if (penalty === 'moves') {
        this.movesLeft = Math.max(0, this.movesLeft - 2);
        res.mimic = true;
        res.message = 'Мимик! Сундук оказался ловушкой: -2 хода.';
      } else {
        const empties = this.grid.emptyCells();
        if (empties.length > 0) {
          const cell = this.rng.pick(empties);
          this.grid.cells[cell.r][cell.c] = { kind: 'hazard' };
        }
        res.mimic = true;
        res.message = 'Мимик! На поле появилась опасная клетка.';
      }
      // small consolation gold
      res.gold = 2;
      this.gold += res.gold;
      this.stats.goldEarned += res.gold;
      return res;
    }

    // gold reward
    let gold = ({ common: 5, rare: 10, epic: 18, legendary: 35 } as Record<Rarity, number>)[chest.rarity];
    if (chest.kind === 'golden') gold = Math.round(gold * 1.8);
    if (this.hasPassive('golden_cube')) gold = Math.round(gold * 1.25);
    if (this.hasSynergyEffect('synergy_greed')) gold = Math.round(gold * 1.35);
    if (this.goldenTouchArmed) { gold *= 2; this.goldenTouchArmed = false; res.message = '[Золотое касание] '; }
    res.gold = gold;
    this.gold += gold;
    this.stats.goldEarned += gold;

    // item reward
    const item = this.rollItem(chest.rarity, chest.kind === 'lucky');
    if (item) {
      res.item = item;
      this.grantItem(item);
    }
    if (chest.kind === 'double') {
      const extra = this.rollItem(chest.rarity, false);
      if (extra) { res.extraItem = extra; this.grantItem(extra); }
    }

    // cursed side effect
    let side = '';
    if (chest.kind === 'cursed') {
      const eff = this.rng.pick(['moves', 'block', 'none'] as const);
      if (eff === 'moves') { this.movesLeft = Math.max(1, this.movesLeft - 2); side = ' Проклятие: -2 хода.'; }
      else if (eff === 'block') {
        const empties = this.grid.emptyCells();
        if (empties.length > 0) { const cell = this.rng.pick(empties); this.grid.cells[cell.r][cell.c] = { kind: 'blocked' }; side = ' Проклятие: клетка заблокирована.'; }
      }
    }
    if (chest.kind === 'explosive') {
      // clear adjacent blocked/hazard
      let cleared = 0;
      for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nr = chest.row + dr, nc = chest.col + dc;
        if (nr < 0 || nr >= this.grid.size || nc < 0 || nc >= this.grid.size) continue;
        const cell = this.grid.cells[nr][nc];
        if (cell.kind === 'blocked' || cell.kind === 'hazard') { this.grid.cells[nr][nc] = { kind: 'empty' }; cleared++; }
      }
      if (cleared > 0) side += ` Взрыв очистил ${cleared} клетку(и).`;
    }

    const kindNames: Record<string, string> = { normal:'сундук', explosive:'взрывной сундук', golden:'золотой сундук', cursed:'проклятый сундук', mimic:'мимик', double:'двойной сундук', unstable:'нестабильный сундук', lucky:'удачливый сундук', greedy:'сундук жадности' };
    const itemText = res.item ? ` Предмет: ${res.item.name}.` : '';
    const extraText = res.extraItem ? ` Доп. предмет: ${res.extraItem.name}!` : '';
    res.message = (res.message || '') + `Открыт ${kindNames[chest.kind] || 'сундук'}: +${res.gold} золота.${itemText}${extraText}${side}`;
    return res;
  }

  rollItem(chestRarity: Rarity, lucky: boolean): ItemDef | undefined {
    // chance to get an item at all
    const chance = ({ common: 0.45, rare: 0.7, epic: 0.9, legendary: 1.0 } as Record<Rarity, number>)[chestRarity];
    if (!this.rng.chance(chance)) return undefined;

    // determine item rarity
    let rRoll = this.rng.next();
    let rarity: Rarity = 'common';
    const bonus = lucky ? 0.1 : 0;
    if (chestRarity === 'legendary') {
      rarity = rRoll < 0.25 + bonus ? 'legendary' : rRoll < 0.65 ? 'epic' : 'rare';
    } else if (chestRarity === 'epic') {
      rarity = rRoll < 0.10 + bonus ? 'legendary' : rRoll < 0.45 ? 'epic' : rRoll < 0.8 ? 'rare' : 'common';
    } else if (chestRarity === 'rare') {
      rarity = rRoll < 0.03 + bonus ? 'legendary' : rRoll < 0.20 ? 'epic' : rRoll < 0.65 ? 'rare' : 'common';
    } else {
      rarity = rRoll < 0.01 + bonus ? 'epic' : rRoll < 0.18 ? 'rare' : 'common';
    }

    const pool = ITEMS.filter(i => i.rarity === rarity && this.meta.unlockedItems.includes(i.id));
    const fallback = ITEMS.filter(i => this.meta.unlockedItems.includes(i.id) && (i.rarity === 'common' || i.rarity === 'rare'));
    const pickFrom = pool.length > 0 ? pool : fallback.length > 0 ? fallback : ITEMS;
    // prefer not giving duplicate passives too often (but allow)
    const nonOwned = pickFrom.filter(i => i.type === 'active' || !this.hasPassive(i.id));
    return this.rng.pick(nonOwned.length > 0 ? nonOwned : pickFrom);
  }

  grantItem(item: ItemDef) {
    if (item.type === 'passive') {
      if (!this.hasPassive(item.id)) {
        this.passiveItems.push({ defId: item.id, cooldownLeft: 0 });
        this.stats.itemsGained++;
      } else {
        // duplicate passive -> convert to gold
        this.gold += 10;
        this.stats.goldEarned += 10;
        this.messages.push(`Дубликат ${item.name} превращён в +10 золота.`);
      }
    } else {
      // active: if slots full, replace oldest or just add up to max
      if (this.activeItems.length < this.maxActiveSlots) {
        this.activeItems.push({ defId: item.id, cooldownLeft: 0 });
        this.stats.itemsGained++;
      } else {
        // replace first slot (simple)
        this.activeItems[0] = { defId: item.id, cooldownLeft: 0 };
        this.stats.itemsGained++;
        this.messages.push(`Активный предмет заменён на ${item.name}.`);
      }
    }
    this.checkSynergies();
    this.maybeUnlockMeta();
  }

  checkSynergies() {
    const before = this.activeSynergies.length;
    for (const syn of SYNERGIES) {
      if (this.activeSynergies.includes(syn.id)) continue;
      if (syn.requires.every(id => this.hasItem(id))) {
        this.activeSynergies.push(syn.id);
        this.stats.synergiesFound++;
        this.messages.push(`Синергия: ${syn.name}!`);
      }
    }
    if (this.activeSynergies.length > before) this.maybeUnlockMeta();
  }

  buildReward(levelType: LevelType): PendingReward {
    let gold = this.level.rewardGold;
    if (this.hasPassive('golden_cube')) gold = Math.round(gold * 1.25);
    if (this.hasSynergyEffect('synergy_greed')) gold = Math.round(gold * 1.35);
    // more gold for epic/legendary reward flavor
    const choices: ItemDef[] = [];
    const picks = 3;
    const rarityBias: Rarity = levelType === 'hard' ? 'epic' : levelType === 'elite' ? 'rare' : 'common';
    for (let i = 0; i < picks; i++) {
      const item = this.rollItem(rarityBias === 'epic' ? 'epic' : rarityBias === 'rare' ? 'rare' : 'common', levelType !== 'normal');
      if (item && !choices.find(c => c.id === item.id)) choices.push(item);
    }
    // ensure at least 2 choices
    while (choices.length < 2) {
      const fallback = this.rng.pick(ITEMS.filter(i => !choices.find(c => c.id === i.id)));
      choices.push(fallback);
    }
    this.gold += gold;
    this.stats.goldEarned += gold;
    return { gold, choices, source: levelType };
  }

  pickReward(itemId: string) {
    if (!this.pendingReward) return;
    const item = getItem(itemId);
    this.grantItem(item);
    this.pendingReward = null;
  }

  skipReward() {
    if (!this.pendingReward) return;
    // small consolation
    this.gold += 5;
    this.stats.goldEarned += 5;
    this.pendingReward = null;
  }

  nextLevel() {
    const next = this.level.index + 1;
    // "win" condition for the run demo: after ante 4 boss (level 12) keep going but mark as won once
    if (next > 12 && !this.runWon) {
      this.runWon = true;
    }
    this.startLevel(next);
  }

  // ---- active items ----

  useActive(itemId: string): UseItemResult {
    const owned = this.activeItems.find(a => a.defId === itemId);
    if (!owned) return { ok: false, message: 'Предмет не найден.' };
    if (owned.cooldownLeft > 0) return { ok: false, message: `Перезарядка: ${owned.cooldownLeft} ход(ов).` };
    if (this.runOver || this.pendingReward) return { ok: false, message: 'Сейчас нельзя использовать предмет.' };

    const def = getItem(itemId);
    switch (def.id) {
      case 'rewind': {
        const ok = this.undo();
        if (!ok) return { ok: false, message: 'Нечего отменять.' };
        owned.cooldownLeft = def.cooldown ?? 6;
        return { ok: true, message: 'Перемотка: последний ход отменён.' };
      }
      case 'magic_blast': {
        let removed = 0;
        for (let i = 0; i < 3; i++) {
          const t = this.grid.randomTile(x => x.value <= 32);
          if (t) { this.grid.removeTile(t.id); removed++; }
        }
        if (removed === 0) return { ok: false, message: 'Нет подходящих плиток для взрыва.' };
        owned.cooldownLeft = def.cooldown ?? 5;
        return { ok: true, message: `Магический взрыв: уничтожено плиток ${removed}.` };
      }
      case 'doubler_active': {
        this.targetingItemId = 'doubler_active';
        return { ok: true, message: 'Выберите плитку для удвоения (клик).', needsTarget: 'tile' };
      }
      case 'shuffle': {
        this.grid.shuffleTiles();
        owned.cooldownLeft = def.cooldown ?? 6;
        return { ok: true, message: 'Перестановка: поле перемешано.' };
      }
      case 'freeze': {
        this.freezeHazardsMoves = 3;
        // also clear existing hazards
        for (let r = 0; r < this.grid.size; r++) for (let c = 0; c < this.grid.size; c++) {
          if (this.grid.cells[r][c].kind === 'hazard') this.grid.cells[r][c].kind = 'empty';
        }
        owned.cooldownLeft = def.cooldown ?? 7;
        return { ok: true, message: 'Заморозка: опасности заморожены на 3 хода.' };
      }
      case 'alchemy': {
        let changed = 0;
        for (let i = 0; i < 2; i++) {
          const t = this.grid.randomTile(x => x.value <= 256);
          if (t) { t.value = t.value * 2; changed++; }
        }
        if (changed === 0) return { ok: false, message: 'Не нашлось плиток для алхимии.' };
        owned.cooldownLeft = def.cooldown ?? 6;
        if (this.grid.maxTile() > this.stats.maxTile) this.stats.maxTile = this.grid.maxTile();
        return { ok: true, message: `Алхимия: улучшено плиток ${changed}.` };
      }
      case 'teleport': {
        const t = this.grid.randomTile();
        if (!t) return { ok: false, message: 'Нет плиток для телепортации.' };
        const empties = this.grid.emptyCells();
        if (empties.length === 0) return { ok: false, message: 'Нет свободных клеток.' };
        const cell = this.rng.pick(empties);
        t.row = cell.r; t.col = cell.c;
        owned.cooldownLeft = def.cooldown ?? 4;
        return { ok: true, message: 'Телепортация: плитка перенесена.' };
      }
      case 'golden_touch': {
        this.goldenTouchArmed = true;
        owned.cooldownLeft = def.cooldown ?? 8;
        return { ok: true, message: 'Золотое касание: следующий сундук даст двойную награду!' };
      }
      default:
        return { ok: false, message: 'Предмет пока не реализован.' };
    }
  }

  useActiveOnTile(itemId: string, tileId: number): UseItemResult {
    if (this.targetingItemId !== itemId) return { ok: false, message: 'Сейчас не выбран этот предмет.' };
    const owned = this.activeItems.find(a => a.defId === itemId);
    if (!owned) return { ok: false, message: 'Предмет не найден.' };
    const def = getItem(itemId);
    if (itemId === 'doubler_active') {
      const tile = this.grid.tiles.find(t => t.id === tileId);
      if (!tile) return { ok: false, message: 'Плитка не найдена.' };
      tile.value *= 2;
      owned.cooldownLeft = def.cooldown ?? 5;
      this.targetingItemId = null;
      if (this.hasSynergyEffect('synergy_gravity')) owned.cooldownLeft = Math.max(1, owned.cooldownLeft - 2);
      if (tile.value > this.stats.maxTile) this.stats.maxTile = tile.value;
      return { ok: true, message: `Удвоитель: плитка стала ${tile.value}.` };
    }
    return { ok: false, message: 'Неподдерживаемая цель.' };
  }

  cancelTargeting() { this.targetingItemId = null; }

  tickCooldowns() {
    for (const a of this.activeItems) {
      if (a.cooldownLeft > 0) a.cooldownLeft--;
    }
  }

  // ---- meta / achievements ----

  maybeUnlockMeta() {
    const snapshot = { ante: this.level?.ante ?? 1, legendaryOpened: this.legendaryChestOpenedThisRun };
    // simple checks
    if (this.stats.maxTile >= 2048) this.unlockAchievement('reach_2048');
    if (this.stats.itemsGained >= 10) this.unlockAchievement('ten_items');
    if (snapshot.ante >= 5) this.unlockAchievement('ante_5');
    if (this.stats.synergiesFound >= 5) this.unlockAchievement('five_synergies');
    if (this.stats.chestsOpened >= 15) this.unlockAchievement('chest_master');
    if (this.legendaryChestOpenedThisRun) this.unlockAchievement('first_legendary');
  }

  unlockAchievement(id: string) {
    if (this.meta.achievements.includes(id)) return;
    this.meta.achievements.push(id);
    GameState.saveMeta(this.meta);
  }

  finalizeRun() {
    if (this.stats.maxTile > this.meta.bestTile) this.meta.bestTile = this.stats.maxTile;
    if (this.level.ante > this.meta.bestAnte) this.meta.bestAnte = this.level.ante;
    // award meta coins
    const metaCoins = this.getMetaCoinsEarned();
    this.meta.coins += metaCoins;
    this.maybeUnlockMeta();
    GameState.saveMeta(this.meta);
  }

  getMetaCoinsEarned(): number {
    return Math.floor(this.stats.goldEarned / 10) + this.stats.levelsCleared;
  }
}


