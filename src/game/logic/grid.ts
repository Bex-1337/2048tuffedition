import type { Tile, Dir, Cell, Chest } from '../data/types';
import { RNG } from './rng';

export interface MoveResult {
  moved: boolean;
  merges: number;
  gainedScore: number;
  spawned: Tile | null;
  openedChests: Chest[];
  movedTiles: Array<{ id: number; from: { r: number; c: number }; to: { r: number; c: number }; mergedInto?: number }>;
  newMax: number;
}

export class GridModel {
  size: number;
  tiles: Tile[] = [];
  cells: Cell[][] = []; // [row][col]
  chests: Chest[] = [];
  private nextId = 1;
  rng: RNG;

  constructor(size: number, rng: RNG) {
    this.size = size;
    this.rng = rng;
    this.resetCells();
  }

  resetCells() {
    this.cells = Array.from({ length: this.size }, () =>
      Array.from({ length: this.size }, () => ({ kind: 'empty' as const }))
    );
  }

  cloneTiles(): Tile[] {
    return this.tiles.map(t => ({ ...t }));
  }

  tileAt(r: number, c: number): Tile | undefined {
    return this.tiles.find(t => t.row === r && t.col === c);
  }

  chestAt(r: number, c: number): Chest | undefined {
    return this.chests.find(ch => !ch.opened && ch.row === r && ch.col === c);
  }

  isBlocked(r: number, c: number): boolean {
    if (r < 0 || r >= this.size || c < 0 || c >= this.size) return true;
    if (this.cells[r][c].kind === 'blocked') return true;
    const chest = this.chestAt(r, c);
    if (chest) return true;
    return false;
  }

  isFreeForSpawn(r: number, c: number): boolean {
    if (r < 0 || r >= this.size || c < 0 || c >= this.size) return false;
    if (this.cells[r][c].kind === 'blocked') return false;
    if (this.chestAt(r, c)) return false;
    if (this.tileAt(r, c)) return false;
    return true;
  }

  emptyCells(): Array<{ r: number; c: number }> {
    const out: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.isFreeForSpawn(r, c)) out.push({ r, c });
      }
    }
    return out;
  }

  spawnTile(preferHigh = 0, magnetBias = false): Tile | null {
    const empties = this.emptyCells();
    if (empties.length === 0) return null;
    const roll = this.rng.next();
    let value = 2;
    const p4 = Math.min(0.35, 0.1 + preferHigh);
    const p8 = Math.min(0.12, preferHigh * 0.4);
    if (roll < p8) value = 8;
    else if (roll < p8 + p4) value = 4;
    else value = 2;

    let cell = this.rng.pick(empties);
    if (magnetBias && this.tiles.length > 0) {
      const maxVal = Math.max(...this.tiles.map(t => t.value));
      const highs = this.tiles.filter(t => t.value === maxVal);
      const anchor = this.rng.pick(highs);
      let best = cell;
      let bestD = 999;
      for (const e of empties) {
        const d = Math.abs(e.r - anchor.row) + Math.abs(e.c - anchor.col);
        if (d < bestD) { bestD = d; best = e; }
      }
      if (this.rng.chance(0.6)) cell = best;
    }

    const tile: Tile = { id: this.nextId++, value, row: cell.r, col: cell.c, isNew: true };
    this.tiles.push(tile);
    return tile;
  }

  spawnInitial(count = 2, preferHigh = 0) {
    for (let i = 0; i < count; i++) this.spawnTile(preferHigh, false);
  }

  private dirVectors(dir: Dir): { dr: number; dc: number; rows: number[]; cols: number[] } {
    const rows = Array.from({ length: this.size }, (_, i) => i);
    const cols = Array.from({ length: this.size }, (_, i) => i);
    if (dir === 'down') rows.reverse();
    if (dir === 'right') cols.reverse();
    const map: Record<Dir, { dr: number; dc: number }> = {
      up: { dr: -1, dc: 0 },
      down: { dr: 1, dc: 0 },
      left: { dr: 0, dc: -1 },
      right: { dr: 0, dc: 1 },
    };
    return { ...map[dir], rows, cols };
  }

  canMove(): boolean {
    if (this.emptyCells().length > 0) return true;
    for (const t of this.tiles) {
      for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nr = t.row + dr, nc = t.col + dc;
        if (nr < 0 || nr >= this.size || nc < 0 || nc >= this.size) continue;
        if (this.cells[nr][nc].kind === 'blocked') continue;
        const other = this.tileAt(nr, nc);
        if (other && other.value === t.value) return true;
        const chest = this.chestAt(nr, nc);
        if (chest && t.value >= chest.requiredValue) return true;
      }
    }
    return false;
  }

  maxTile(): number {
    return this.tiles.reduce((m, t) => Math.max(m, t.value), 0);
  }

  move(dir: Dir, opts: { preferHigh: number; magnet: boolean; spawn: boolean }): MoveResult {
    const { dr, dc, rows, cols } = this.dirVectors(dir);
    const movedTiles: MoveResult['movedTiles'] = [];
    const openedChests: Chest[] = [];
    let moved = false;
    let merges = 0;
    let gainedScore = 0;
    let maxSeen = this.maxTile();

    for (const t of this.tiles) { t.mergedFrom = false; t.isNew = false; }

    const order: Tile[] = [];
    for (const r of rows) for (const c of cols) {
      const t = this.tileAt(r, c);
      if (t) order.push(t);
    }

    const removed = new Set<number>();
    const placed: Tile[] = [];

    for (const tile of order) {
      if (removed.has(tile.id)) continue;
      let r = tile.row;
      let c = tile.col;
      let nr = r + dr;
      let nc = c + dc;
      let targetR = r;
      let targetC = c;
      let merged = false;
      let openedChest: Chest | undefined;

      while (nr >= 0 && nr < this.size && nc >= 0 && nc < this.size) {
        if (this.cells[nr][nc].kind === 'blocked') break;
        const chest = this.chestAt(nr, nc);
        if (chest) {
          if (tile.value >= chest.requiredValue) {
            targetR = nr; targetC = nc;
            openedChest = chest;
          }
          break;
        }
        const occ = placed.find(p => p.row === nr && p.col === nc);
        if (occ) {
          if (occ.value === tile.value && !occ.mergedFrom) {
            targetR = nr; targetC = nc;
            merged = true;
          }
          break;
        }
        targetR = nr; targetC = nc;
        nr += dr; nc += dc;
      }

      if (openedChest) {
        moved = moved || (targetR !== r || targetC !== c);
        movedTiles.push({ id: tile.id, from: { r, c }, to: { r: targetR, c: targetC } });
        removed.add(tile.id);
        if (!openedChest.opened) {
          openedChest.opened = true;
          openedChests.push(openedChest);
        }
        if (tile.value > maxSeen) maxSeen = tile.value;
        continue;
      }

      if (merged) {
        const target = placed.find(p => p.row === targetR && p.col === targetC)!;
        moved = true;
        movedTiles.push({ id: tile.id, from: { r, c }, to: { r: targetR, c: targetC }, mergedInto: target.id });
        removed.add(tile.id);
        target.value *= 2;
        target.mergedFrom = true;
        merges++;
        gainedScore += target.value;
        if (target.value > maxSeen) maxSeen = target.value;
      } else {
        if (targetR !== r || targetC !== c) moved = true;
        movedTiles.push({ id: tile.id, from: { r, c }, to: { r: targetR, c: targetC } });
        removed.add(tile.id);
        placed.push({ ...tile, row: targetR, col: targetC });
        if (tile.value > maxSeen) maxSeen = tile.value;
      }
    }

    this.tiles = placed;
    let spawned: Tile | null = null;
    if (moved && opts.spawn) {
      spawned = this.spawnTile(opts.preferHigh, opts.magnet);
      if (spawned && spawned.value > maxSeen) maxSeen = spawned.value;
    }

    return { moved, merges, gainedScore, spawned, openedChests, movedTiles, newMax: Math.max(maxSeen, this.maxTile()) };
  }

  removeTile(id: number) { this.tiles = this.tiles.filter(t => t.id !== id); }

  randomTile(predicate?: (t: Tile) => boolean): Tile | undefined {
    const pool = predicate ? this.tiles.filter(predicate) : this.tiles;
    if (pool.length === 0) return undefined;
    return this.rng.pick(pool);
  }

  addSpecificTile(value: number): Tile | null {
    const empties = this.emptyCells();
    if (empties.length === 0) return null;
    const cell = this.rng.pick(empties);
    const tile: Tile = { id: this.nextId++, value, row: cell.r, col: cell.c, isNew: true };
    this.tiles.push(tile);
    return tile;
  }

  shuffleTiles() {
    const empties = this.emptyCells();
    const positions = this.tiles.map(t => ({ r: t.row, c: t.col })).concat(empties);
    const shuffled = this.rng.shuffle(positions);
    this.tiles.forEach((t, i) => { t.row = shuffled[i].r; t.col = shuffled[i].c; });
  }

  placeChest(chest: Chest) {
    const existing = this.tileAt(chest.row, chest.col);
    if (existing) this.removeTile(existing.id);
    this.chests.push(chest);
  }
}
