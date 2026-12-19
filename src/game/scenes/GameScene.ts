import Phaser from 'phaser';
import type { GameState } from '../logic/state';
import type { Tile, Chest, Dir } from '../data/types';
import { RARITY_COLORS } from '../data/types';
import { chestKindLabel } from '../logic/chest';
import { UIManager } from '../ui/dom';

interface VisualTile {
  id: number;
  value: number;
  container: Phaser.GameObjects.Container;
  rect: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
}

export class GameScene extends Phaser.Scene {
  state: GameState;
  ui: UIManager;
  private boardOriginX = 0;
  private boardOriginY = 0;
  private boardSizePx = 480;
  private tileGap = 10;
  private tileSize = 100;
  private visuals: Map<number, VisualTile> = new Map();
  private chestVisuals: Map<number, Phaser.GameObjects.Container> = new Map();
  private cellVisuals: Phaser.GameObjects.Rectangle[][] = [];
  private animating = false;
  private inputLocked = false;
  private keyboardBound = false;

  constructor(state: GameState, ui: UIManager) {
    super('GameScene');
    this.state = state;
    this.ui = ui;
  }

  create() {
    this.cameras.main.setBackgroundColor('#1a1625');
    this.visuals.clear();
    this.chestVisuals.clear();
    this.cellVisuals = [];
    this.animating = false;
    this.inputLocked = false;
    this.renderGrid(true);
    this.registerInput();
    this.ui.refreshAll();
    this.ui.pushMessage(`Уровень ${this.state.level.index}: собери ${this.state.level.target}.`);
  }

  restartLevel() {
    this.visuals.forEach(v => v.container.destroy());
    this.visuals.clear();
    this.chestVisuals.forEach(v => v.destroy());
    this.chestVisuals.clear();
    this.cellVisuals = [];
    this.animating = false;
    this.inputLocked = false;
    this.renderGrid(true);
    this.ui.refreshAll();

    const bonus = (this.state as any)._shopBonusMoves || 0;
    if (bonus > 0) {
      this.state.movesLeft += bonus;
      (this.state as any)._shopBonusMoves = 0;
      this.ui.pushMessage(`Бонус магазина: +${bonus} хода.`);
      this.ui.refreshHud();
    }
  }

  private registerInput() {
    if (!this.input.keyboard || this.keyboardBound) return;
    this.keyboardBound = true;
    this.input.keyboard.on('keydown', (ev: KeyboardEvent) => {
      const key = ev.key.toLowerCase();
      let dir: Dir | null = null;
      if (key === 'arrowup' || key === 'w') dir = 'up';
      else if (key === 'arrowdown' || key === 's') dir = 'down';
      else if (key === 'arrowleft' || key === 'a') dir = 'left';
      else if (key === 'arrowright' || key === 'd') dir = 'right';
      if (dir) {
        ev.preventDefault();
        this.handleMove(dir);
      }
    });
  }

  private layoutMetrics() {
    const size = this.state.grid.size;
    const padding = 20;
    this.boardSizePx = 520 - padding * 2;
    this.tileGap = size === 3 ? 14 : 10;
    this.tileSize = Math.floor((this.boardSizePx - this.tileGap * (size + 1)) / size);
    const actualBoard = this.tileGap + size * (this.tileSize + this.tileGap);
    this.boardOriginX = Math.floor((520 - actualBoard) / 2);
    this.boardOriginY = Math.floor((520 - actualBoard) / 2);
    return { actualBoard };
  }

  private cellPos(row: number, col: number): { x: number; y: number } {
    const x = this.boardOriginX + this.tileGap + col * (this.tileSize + this.tileGap) + this.tileSize / 2;
    const y = this.boardOriginY + this.tileGap + row * (this.tileSize + this.tileGap) + this.tileSize / 2;
    return { x, y };
  }

  renderGrid(full = false) {
    const { actualBoard } = this.layoutMetrics();
    if (full) {
      this.children.removeAll();
      this.visuals.clear();
      this.chestVisuals.clear();
      this.cellVisuals = [];
      // board bg
      const bg = this.add.rectangle(260, 260, actualBoard, actualBoard, 0x2b223b, 1);
      bg.setStrokeStyle(4, 0x7a6aa0);
      bg.setOrigin(0.5);

      // cells
      for (let r = 0; r < this.state.grid.size; r++) {
        this.cellVisuals[r] = [];
        for (let c = 0; c < this.state.grid.size; c++) {
          const { x, y } = this.cellPos(r, c);
          const cell = this.state.grid.cells[r][c];
          const fill = cell.kind === 'blocked' ? 0x3a2a2a : cell.kind === 'hazard' ? 0x3a1f2f : 0x3a304f;
          const rect = this.add.rectangle(x, y, this.tileSize, this.tileSize, fill, 1);
          rect.setStrokeStyle(2, cell.kind === 'blocked' ? 0x8a5050 : cell.kind === 'hazard' ? 0xcc6688 : 0x5e4f7a);
          this.cellVisuals[r][c] = rect;

          if (cell.kind === 'blocked') {
            this.add.text(x, y, 'X', { fontFamily: 'monospace', fontSize: '28px', color: '#a07070' }).setOrigin(0.5);
          } else if (cell.kind === 'hazard') {
            this.add.text(x, y, '!', { fontFamily: 'monospace', fontSize: '28px', color: '#ff99aa' }).setOrigin(0.5);
          }
        }
      }
    } else {
      // refresh cell colors
      for (let r = 0; r < this.state.grid.size; r++) {
        for (let c = 0; c < this.state.grid.size; c++) {
          const rect = this.cellVisuals[r]?.[c];
          if (!rect) continue;
          const cell = this.state.grid.cells[r][c];
          const fill = cell.kind === 'blocked' ? 0x3a2a2a : cell.kind === 'hazard' ? 0x3a1f2f : 0x3a304f;
          rect.setFillStyle(fill, 1);
          rect.setStrokeStyle(2, cell.kind === 'blocked' ? 0x8a5050 : cell.kind === 'hazard' ? 0xcc6688 : 0x5e4f7a);
        }
      }
    }

    this.renderChests();
    this.renderTiles();
  }

  private renderChests() {
    // remove missing
    for (const [id, cont] of this.chestVisuals) {
      const still = this.state.grid.chests.find(c => c.id === id && !c.opened);
      if (!still) { cont.destroy(); this.chestVisuals.delete(id); }
    }
    // add/update
    for (const chest of this.state.grid.chests) {
      if (chest.opened) continue;
      if (this.chestVisuals.has(chest.id)) continue;
      const cont = this.createChestVisual(chest);
      this.chestVisuals.set(chest.id, cont);
    }
  }

  private createChestVisual(chest: Chest): Phaser.GameObjects.Container {
    const { x, y } = this.cellPos(chest.row, chest.col);
    const color = RARITY_COLORS[chest.rarity];
    const rect = this.add.rectangle(0, 0, this.tileSize - 8, this.tileSize - 8, 0x1a1422, 1);
    rect.setStrokeStyle(3, color, 1);
    const icon = this.add.text(0, -10, '📦', { fontSize: this.state.grid.size === 3 ? '28px' : '24px' }).setOrigin(0.5);
    const label = this.add.text(0, 16, `${chest.requiredValue}`, {
      fontFamily: 'monospace', fontSize: this.state.grid.size === 3 ? '18px' : '15px', color: '#ffffff'
    }).setOrigin(0.5);
    const kind = this.add.text(0, 34, chestKindLabel(chest.kind).slice(0, 6), {
      fontFamily: 'monospace', fontSize: '9px', color: '#d8c8ff'
    }).setOrigin(0.5);

    const cont = this.add.container(x, y, [rect, icon, label, kind]);
    cont.setSize(this.tileSize, this.tileSize);
    cont.setDepth(5);
    // subtle pulse
    this.tweens.add({ targets: cont, scaleX: 1.03, scaleY: 1.03, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return cont;
  }

  private renderTiles() {
    // remove visuals not in state
    for (const [id, v] of this.visuals) {
      if (!this.state.grid.tiles.find(t => t.id === id)) {
        this.tweens.add({ targets: v.container, alpha: 0, scale: 0.5, duration: 100, onComplete: () => v.container.destroy() });
        this.visuals.delete(id);
      }
    }

    // add/update
    for (const tile of this.state.grid.tiles) {
      const existing = this.visuals.get(tile.id);
      if (!existing) {
        const v = this.createTileVisual(tile);
        this.visuals.set(tile.id, v);
        // spawn animation
        v.container.setScale(0.2);
        v.container.setAlpha(0);
        this.tweens.add({ targets: v.container, scale: 1, alpha: 1, duration: 120, ease: 'Back.easeOut' });
      } else {
        this.updateTileVisual(existing, tile);
      }
    }
  }

  private tileStyle(value: number): { bg: number; fg: string; fontSize: number } {
    const styles: Record<number, { bg: number; fg: string }> = {
      2: { bg: 0x5b4f72, fg: '#f3ead8' },
      4: { bg: 0x6d5a86, fg: '#fff3d8' },
      8: { bg: 0x8a5a3c, fg: '#fff3d8' },
      16: { bg: 0xb06a3a, fg: '#fff7e6' },
      32: { bg: 0xc75a4a, fg: '#fff7e6' },
      64: { bg: 0xd44d5a, fg: '#fff7e6' },
      128: { bg: 0x4f8fcb, fg: '#f5fbff' },
      256: { bg: 0x3f7ac2, fg: '#f5fbff' },
      512: { bg: 0x8b63d2, fg: '#fbf5ff' },
      1024: { bg: 0xb05ac8, fg: '#fff5ff' },
      2048: { bg: 0xe0a83a, fg: '#2a1a00' },
      4096: { bg: 0xf0bf4a, fg: '#2a1a00' },
      8192: { bg: 0xffd36b, fg: '#2a1a00' },
    };
    const fixed = styles[value] || { bg: 0x2f9a7a, fg: '#f4fff8' };
    let fontSize = this.state.grid.size === 3 ? 34 : 30;
    if (value >= 1024) fontSize = this.state.grid.size === 3 ? 24 : 22;
    else if (value >= 128) fontSize = this.state.grid.size === 3 ? 28 : 26;
    return { bg: fixed.bg, fg: fixed.fg, fontSize };
  }

  private createTileVisual(tile: Tile): VisualTile {
    const { x, y } = this.cellPos(tile.row, tile.col);
    const style = this.tileStyle(tile.value);
    const rect = this.add.rectangle(0, 0, this.tileSize - 6, this.tileSize - 6, style.bg, 1);
    rect.setStrokeStyle(2, 0xffffff, 0.15);
    const text = this.add.text(0, 0, String(tile.value), {
      fontFamily: 'monospace',
      fontSize: `${style.fontSize}px`,
      color: style.fg,
      fontStyle: 'bold',
    }).setOrigin(0.5);
    const cont = this.add.container(x, y, [rect, text]);
    cont.setSize(this.tileSize, this.tileSize);
    cont.setDepth(10);
    cont.setInteractive(new Phaser.Geom.Rectangle(-this.tileSize/2, -this.tileSize/2, this.tileSize, this.tileSize), Phaser.Geom.Rectangle.Contains);
    cont.on('pointerdown', () => this.onTileClick(tile.id));
    return { id: tile.id, value: tile.value, container: cont, rect, text };
  }

  private updateTileVisual(v: VisualTile, tile: Tile) {
    const { x, y } = this.cellPos(tile.row, tile.col);
    const style = this.tileStyle(tile.value);
    // animate move
    this.tweens.add({ targets: v.container, x, y, duration: 90, ease: 'Quad.easeOut' });
    if (v.value !== tile.value) {
      v.value = tile.value;
      v.rect.setFillStyle(style.bg, 1);
      v.text.setText(String(tile.value));
      v.text.setFontSize(style.fontSize);
      v.text.setColor(style.fg);
      // pop
      this.tweens.add({ targets: v.container, scaleX: 1.12, scaleY: 1.12, duration: 70, yoyo: true, ease: 'Quad.easeOut' });
    }
  }

  private onTileClick(tileId: number) {
    if (this.state.targetingItemId) {
      const res = this.state.useActiveOnTile(this.state.targetingItemId, tileId);
      this.ui.pushMessage(res.message);
      if (res.ok) {
        this.renderGrid();
        this.ui.refreshHud();
        this.ui.refreshActives();
        this.ui.refreshStats();
      }
    }
  }

  private async handleMove(dir: Dir) {
    if (this.animating || this.inputLocked) return;
    if (this.state.runOver || this.state.pendingReward) return;
    this.animating = true;
    const outcome = this.state.move(dir);
    if (!outcome.result.moved) {
      this.animating = false;
      if (outcome.messages.length) this.ui.pushMessages(outcome.messages);
      return;
    }

    // animate known moved tiles to their destinations (best-effort)
    for (const mv of outcome.result.movedTiles) {
      const vis = this.visuals.get(mv.id);
      if (vis) {
        const { x, y } = this.cellPos(mv.to.r, mv.to.c);
        this.tweens.add({ targets: vis.container, x, y, duration: 80, ease: 'Quad.easeOut' });
      }
    }

    // wait a bit then sync visuals
    this.time.delayedCall(95, () => {
      this.renderGrid();
      this.ui.handleMoveOutcome(outcome);
      this.animating = false;
    });
  }
}

