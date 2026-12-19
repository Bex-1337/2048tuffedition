import { getItem, ITEMS } from '../data/items';
import { SYNERGIES } from '../data/synergies';
import { LEVEL_MODIFIERS, levelTypeLabel } from '../logic/levels';
import type { GameState, MoveOutcome } from '../logic/state';
import type { ItemDef } from '../data/types';
import { RARITY_CSS, RARITY_LABEL } from '../data/types';

export class UIManager {
  state: GameState;
  scene: any = null;
  game: any = null;
  private messages: string[] = [];

  constructor(state: GameState) {
    this.state = state;
  }

  bind(state: GameState, scene: any, game: any) {
    this.state = state;
    this.scene = scene;
    this.game = game;
  }

  refreshMenu() {
    const m = this.state.meta;
    setText('menu-best-ante', String(m.bestAnte || 1));
    setText('menu-best-tile', String(m.bestTile || 2));
    setText('menu-meta-coins', String(m.coins || 0));
  }

  refreshAll() {
    this.refreshHud();
    this.refreshItems();
    this.refreshStats();
    this.refreshModifiers();
  }

  refreshHud() {
    const s = this.state;
    const l = s.level;
    setText('hud-ante', String(l.ante));
    setText('hud-level', String(l.index));
    setText('hud-target', String(l.target));
    setText('hud-moves', String(s.movesLeft));
    setText('hud-gold', String(s.gold));
    setText('hud-chests', String(s.stats.chestsOpened));

    const typeEl = document.getElementById('hud-type')!;
    typeEl.textContent = levelTypeLabel(l.type);
    typeEl.className = `pill type-pill ${l.type}`;
  }

  refreshStats() {
    const s = this.state.stats;
    const el = document.getElementById('run-stats')!;
    el.innerHTML = `
      <div><span>Макс. плитка</span><span>${s.maxTile}</span></div>
      <div><span>Слияния</span><span>${s.merges}</span></div>
      <div><span>Сундуки</span><span>${s.chestsOpened}</span></div>
      <div><span>Предметы</span><span>${s.itemsGained}</span></div>
      <div><span>Золото за забег</span><span>${s.goldEarned}</span></div>
      <div><span>Уровней пройдено</span><span>${s.levelsCleared}</span></div>
    `;
  }

  refreshModifiers() {
    const bar = document.getElementById('modifiers-bar')!;
    const mods = this.state.level.modifiers;
    if (mods.length === 0) {
      bar.innerHTML = `<span class="mod-chip buff">Модификаторов нет</span>`;
      return;
    }
    bar.innerHTML = mods.map(id => {
      const m = LEVEL_MODIFIERS[id];
      const name = m ? m.name : id;
      const desc = m ? m.description : '';
      return `<span class="mod-chip" title="${escapeHtml(desc)}">${escapeHtml(name)}</span>`;
    }).join('');
  }

  refreshItems() {
    this.refreshPassives();
    this.refreshActives();
    this.refreshSynergies();
  }

  refreshPassives() {
    const el = document.getElementById('passive-list')!;
    if (this.state.passiveItems.length === 0) {
      el.innerHTML = `<div class="empty-note">Пока пусто. Открывай сундуки!</div>`;
      return;
    }
    el.innerHTML = this.state.passiveItems.map(owned => {
      const def = getItem(owned.defId);
      return this.renderItemCard(def);
    }).join('');
  }

  refreshActives() {
    const el = document.getElementById('active-list')!;
    if (this.state.activeItems.length === 0) {
      el.innerHTML = `<div class="empty-note">Нет активных предметов.</div>`;
      return;
    }
    el.innerHTML = this.state.activeItems.map(owned => {
      const def = getItem(owned.defId);
      const cd = owned.cooldownLeft;
      const ready = cd <= 0;
      const targeting = this.state.targetingItemId === def.id;
      const status = targeting ? 'Выберите цель...' : (ready ? 'Готово (клик)' : `Перезарядка: ${cd}`);
      const synergyText = this.getSynergyTextForItem(def.id);
      return `
        <div class="item-card active-card rarity-${def.rarity} ${ready ? 'ready' : 'on-cooldown'} ${targeting ? 'targeting' : ''}" data-active-id="${def.id}">
          <div class="icon">${def.icon}</div>
          <div class="meta">
            <div class="name">${escapeHtml(def.name)}</div>
            <div class="rarity" style="color:${RARITY_CSS[def.rarity]}">${RARITY_LABEL[def.rarity]}</div>
            <div class="cooldown">${status}</div>
          </div>
          <div class="tooltip">
            <div class="tt-name">${escapeHtml(def.name)}</div>
            <div class="tt-desc">${escapeHtml(def.description)}</div>
            ${synergyText ? `<div class="tt-syn">Синергии: ${escapeHtml(synergyText)}</div>` : ''}
          </div>
        </div>`;
    }).join('');

    el.querySelectorAll<HTMLElement>('[data-active-id]').forEach(node => {
      node.addEventListener('click', () => {
        const id = node.dataset.activeId!;
        this.onActiveClick(id);
      });
    });
  }

  onActiveClick(id: string) {
    if (this.state.targetingItemId === id) {
      this.state.cancelTargeting();
      this.pushMessage('Выбор цели отменён.');
      this.refreshActives();
      return;
    }
    const res = this.state.useActive(id);
    this.pushMessage(res.message);
    if (res.ok && !res.needsTarget) {
      // some actives may affect board immediately
      this.scene?.renderGrid?.();
      this.refreshHud();
      this.refreshStats();
    }
    this.refreshActives();
  }

  refreshSynergies() {
    const el = document.getElementById('synergy-list')!;
    if (this.state.activeSynergies.length === 0) {
      el.innerHTML = `<div class="empty-note">Пока нет синергий.</div>`;
      return;
    }
    el.innerHTML = this.state.activeSynergies.map(id => {
      const def = SYNERGIES.find(s => s.id === id);
      if (!def) return '';
      return `<div class="synergy-card"><div class="s-name">${escapeHtml(def.name)}</div><div>${escapeHtml(def.description)}</div></div>`;
    }).join('');
  }

  renderItemCard(def: ItemDef): string {
    const synergyText = this.getSynergyTextForItem(def.id);
    return `
      <div class="item-card rarity-${def.rarity}">
        <div class="icon">${def.icon}</div>
        <div class="meta">
          <div class="name">${escapeHtml(def.name)}</div>
          <div class="rarity" style="color:${RARITY_CSS[def.rarity]}">${RARITY_LABEL[def.rarity]}</div>
        </div>
        <div class="tooltip">
          <div class="tt-name">${escapeHtml(def.name)}</div>
          <div class="tt-desc">${escapeHtml(def.description)}</div>
          <div class="tt-desc"><i>${def.type === 'active' ? 'Активный' : 'Пассивный'} предмет</i></div>
          ${synergyText ? `<div class="tt-syn">Синергии: ${escapeHtml(synergyText)}</div>` : ''}
        </div>
      </div>`;
  }

  getSynergyTextForItem(itemId: string): string {
    return SYNERGIES.filter(s => s.requires.includes(itemId)).map(s => s.name).join(', ');
  }

  pushMessage(msg: string) {
    if (!msg) return;
    this.messages.unshift(msg);
    this.messages = this.messages.slice(0, 4);
    this.renderMessages();
  }

  pushMessages(msgs: string[]) {
    for (const m of msgs) {
      if (!m) continue;
      this.messages.unshift(m);
    }
    this.messages = this.messages.slice(0, 4);
    this.renderMessages();
  }

  renderMessages() {
    const el = document.getElementById('message-log')!;
    if (this.messages.length === 0) {
      el.innerHTML = `<div class="msg dim">Добро пожаловать в забег. Собери целевое число!</div>`;
      return;
    }
    el.innerHTML = this.messages.map((m, i) => `<div class="msg ${i > 0 ? 'dim' : ''}">${escapeHtml(m)}</div>`).join('');
  }

  showRewardModal(_outcome: MoveOutcome) {
    const reward = this.state.pendingReward;
    if (!reward) return;
    const overlay = document.getElementById('overlay')!;
    overlay.classList.remove('hidden');

    const cards = reward.choices.map(item => {
      const synergyText = this.getSynergyTextForItem(item.id);
      return `
        <div class="reward-card rarity-${item.rarity}" data-reward-id="${item.id}">
          <div class="r-icon">${item.icon}</div>
          <div class="r-name">${escapeHtml(item.name)}</div>
          <div class="r-rarity" style="color:${RARITY_CSS[item.rarity]}">${RARITY_LABEL[item.rarity]} / ${item.type === 'active' ? 'Активный' : 'Пассивный'}</div>
          <div class="r-desc">${escapeHtml(item.description)}</div>
          ${synergyText ? `<div class="r-desc" style="color:#9af0a8;margin-top:6px;">Синергия: ${escapeHtml(synergyText)}</div>` : ''}
        </div>`;
    }).join('');

    overlay.innerHTML = `
      <div class="modal">
        <h2>Уровень пройден!</h2>
        <div class="modal-sub">Цель ${this.state.level.target} достигнута. Награда: +${reward.gold} золота. Выберите предмет:</div>
        <div class="reward-cards">${cards}</div>
        <div class="modal-actions">
          <button class="btn" id="reward-skip">Пропустить (+5 золота)</button>
        </div>
      </div>`;

    overlay.querySelectorAll<HTMLElement>('[data-reward-id]').forEach(node => {
      node.addEventListener('click', () => {
        const id = node.dataset.rewardId!;
        this.state.pickReward(id);
        this.afterReward();
      });
    });
    document.getElementById('reward-skip')!.addEventListener('click', () => {
      this.state.skipReward();
      this.afterReward();
    });
  }

  afterReward() {
    const overlay = document.getElementById('overlay')!;
    // show shop every 3 levels (end of ante) before next level
    const justCleared = this.state.level.index;
    if (justCleared % 3 === 0) {
      this.showShopModal(() => this.proceedToNextLevel());
    } else {
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
      this.proceedToNextLevel();
    }
  }

  proceedToNextLevel() {
    this.state.nextLevel();
    this.scene?.restartLevel?.();
    this.refreshAll();
    this.pushMessage(`Уровень ${this.state.level.index}: цель ${this.state.level.target}.`);
  }

  showShopModal(onClose: () => void) {
    const overlay = document.getElementById('overlay')!;
    overlay.classList.remove('hidden');
    const offers = this.rollShopOffers();
    this.renderShop(offers, onClose);
  }

  rollShopOffers(): ShopOffer[] {
    const pool = ITEMS.filter(i => this.state.meta.unlockedItems.includes(i.id));
    const picks = this.state.rng.shuffle(pool).slice(0, 3);
    return picks.map(item => ({ item, price: priceFor(item), sold: false }));
  }

  renderShop(offers: ShopOffer[], onClose: () => void) {
    const overlay = document.getElementById('overlay')!;
    const cards = offers.map((o, idx) => {
      const def = o.item;
      const affordable = this.state.gold >= o.price;
      return `
        <div class="reward-card rarity-${def.rarity}" data-shop-idx="${idx}" style="${o.sold ? 'opacity:0.45;pointer-events:none;' : ''}">
          <div class="r-icon">${def.icon}</div>
          <div class="r-name">${escapeHtml(def.name)}</div>
          <div class="r-rarity" style="color:${RARITY_CSS[def.rarity]}">${RARITY_LABEL[def.rarity]}</div>
          <div class="r-desc">${escapeHtml(def.description)}</div>
          <div style="margin-top:8px;color:${affordable ? '#ffd86f' : '#ff8f8f'};font-size:20px;">${o.sold ? 'Продано' : `Цена: ${o.price} зол.`}</div>
        </div>`;
    }).join('');

    overlay.innerHTML = `
      <div class="modal">
        <h2>Магазин</h2>
        <div class="modal-sub">Ante ${this.state.level.ante} завершён. Потрать золото перед следующим уровнем. У тебя: <b style="color:#ffd86f">${this.state.gold}</b> зол.</div>
        <div class="reward-cards">${cards}</div>
        <div class="modal-actions">
          <button class="btn" id="shop-heal">+2 хода на след. уровень (12 зол.)</button>
          <button class="btn primary" id="shop-continue">Продолжить</button>
        </div>
      </div>`;

    overlay.querySelectorAll<HTMLElement>('[data-shop-idx]').forEach(node => {
      node.addEventListener('click', () => {
        const idx = Number(node.dataset.shopIdx);
        const offer = offers[idx];
        if (!offer || offer.sold) return;
        if (this.state.gold < offer.price) { this.pushMessage('Не хватает золота.'); this.renderShop(offers, onClose); return; }
        this.state.gold -= offer.price;
        this.state.grantItem(offer.item);
        offer.sold = true;
        this.pushMessage(`Куплено: ${offer.item.name}.`);
        this.refreshAll();
        this.renderShop(offers, onClose);
      });
    });

    document.getElementById('shop-heal')!.addEventListener('click', () => {
      if (this.state.gold < 12) { this.pushMessage('Не хватает золота.'); return; }
      this.state.gold -= 12;
      this.state.movesLeft += 2; // small immediate benefit for next level start? better give bonus via a flag; simplest: grant gold-back equivalent or store
      this.state.shopBonusMovesNextLevel += 2;
      this.pushMessage('Подготовка: +2 хода на следующий уровень.');
      this.refreshHud();
      this.renderShop(offers, onClose);
    });

    document.getElementById('shop-continue')!.addEventListener('click', () => {
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
      onClose();
    });
  }

  showGameOver() {
    const overlay = document.getElementById('overlay')!;
    overlay.classList.remove('hidden');
    const s = this.state.stats;
    const metaEarned = this.state.getMetaCoinsEarned();
    overlay.innerHTML = `
      <div class="modal">
        <h2>Забег окончен</h2>
        <div class="modal-sub">Ходы закончились. Но каждая попытка делает тебя сильнее.</div>
        <div class="summary-grid">
          <div class="summary-item"><div class="label">Достигнутый Ante</div><div class="value">${this.state.level.ante}</div></div>
          <div class="summary-item"><div class="label">Макс. плитка</div><div class="value">${s.maxTile}</div></div>
          <div class="summary-item"><div class="label">Уровней пройдено</div><div class="value">${s.levelsCleared}</div></div>
          <div class="summary-item"><div class="label">Сундуков открыто</div><div class="value">${s.chestsOpened}</div></div>
          <div class="summary-item"><div class="label">Предметов получено</div><div class="value">${s.itemsGained}</div></div>
          <div class="summary-item"><div class="label">Синергий</div><div class="value">${s.synergiesFound}</div></div>
          <div class="summary-item"><div class="label">Золото за забег</div><div class="value">${s.goldEarned}</div></div>
          <div class="summary-item"><div class="label">Мета-монеты</div><div class="value">+${metaEarned}</div></div>
        </div>
        <div class="modal-actions">
          <button class="btn primary" id="go-menu">В меню</button>
          <button class="btn" id="go-retry">Новый забег</button>
        </div>
      </div>`;

    document.getElementById('go-menu')!.addEventListener('click', () => {
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
      (window as any).__rogue2048.showMenu();
    });
    document.getElementById('go-retry')!.addEventListener('click', () => {
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
      this.state.startRun();
      this.scene?.restartLevel?.();
      this.refreshAll();
      this.pushMessage('Новый забег начался!');
    });
  }

  handleMoveOutcome(outcome: MoveOutcome) {
    if (outcome.movesSpent > 0) this.state.tickCooldowns();
    if (outcome.messages.length) this.pushMessages(outcome.messages);
    this.refreshHud();
    this.refreshStats();
    this.refreshActives();
    this.refreshPassives();
    this.refreshSynergies();

    if (outcome.levelCleared) {
      // small delay for visuals
      setTimeout(() => this.showRewardModal(outcome), 250);
      return;
    }
    if (outcome.gameOver) {
      setTimeout(() => this.showGameOver(), 350);
      return;
    }
  }
}

interface ShopOffer { item: ItemDef; price: number; sold: boolean; }

function priceFor(item: ItemDef): number {
  const base = { common: 15, rare: 25, epic: 40, legendary: 70 }[item.rarity];
  return base + (item.type === 'active' ? 5 : 0);
}

function setText(id: string, v: string) {
  const el = document.getElementById(id);
  if (el) el.textContent = v;
}
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]!));
}


