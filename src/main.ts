import Phaser from 'phaser';
import { GameScene } from './game/scenes/GameScene';
import { UIManager } from './game/ui/dom';
import { GameState } from './game/logic/state';
import './style.css';

const meta = GameState.loadMeta();
const state = new GameState(meta);

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <div id="game-root">
    <div id="menu-screen" class="screen">
      <div class="menu-card">
        <div class="logo-title">2048: ROGUE DESCENT</div>
        <div class="logo-sub">Соединяй числа. Открывай сундуки. Собирай безумные синергии.</div>
        <div class="menu-stats">
          <div class="stat-pill">Лучший Ante: <b id="menu-best-ante">1</b></div>
          <div class="stat-pill">Лучшая плитка: <b id="menu-best-tile">2</b></div>
          <div class="stat-pill">Мета-монеты: <b id="menu-meta-coins">0</b></div>
        </div>
        <button id="btn-new-run" class="btn primary big">Новый забег</button>
        <button id="btn-how" class="btn">Как играть</button>
        <div id="how-panel" class="how-panel hidden">
          <p><b>Цель:</b> собери целевое число на плитке, чтобы пройти уровень.</p>
          <p><b>Управление:</b> WASD / стрелки — двигать плитки. Клик по активному предмету — использовать. Клик по плитке — когда предмет просит цель.</p>
          <p><b>Сундуки:</b> подведи плитку с нужным числом к сундуку, чтобы открыть его и получить предмет/золото.</p>
          <p><b>Забег:</b> ходы ограничены. Если ходы кончились до цели — забег окончен. Между уровнями выбирай награды и собирай синергии.</p>
        </div>
      </div>
    </div>

    <div id="hud" class="hud hidden">
      <div class="hud-left">
        <div class="hud-title">2048: ROGUE DESCENT</div>
        <div class="hud-row">
          <div class="pill">Ante <b id="hud-ante">1</b></div>
          <div class="pill">Уровень <b id="hud-level">1</b></div>
          <div class="pill type-pill" id="hud-type">Обычный</div>
        </div>
      </div>
      <div class="hud-center">
        <div class="target-box">
          <div class="target-label">ЦЕЛЬ</div>
          <div class="target-value" id="hud-target">8</div>
        </div>
      </div>
      <div class="hud-right">
        <div class="hud-row">
          <div class="pill">Ходы <b id="hud-moves">20</b></div>
          <div class="pill gold">Золото <b id="hud-gold">0</b></div>
          <div class="pill">Сундуки <b id="hud-chests">0</b></div>
        </div>
        <div class="hud-row">
          <button id="btn-restart" class="btn small danger">В меню</button>
        </div>
      </div>
    </div>

    <div id="main-layout" class="main-layout hidden">
      <div class="side-panel left-panel">
        <div class="panel-title">Пассивные предметы</div>
        <div id="passive-list" class="item-list"></div>
        <div class="panel-title" style="margin-top:12px;">Синергии</div>
        <div id="synergy-list" class="synergy-list"></div>
      </div>

      <div class="board-wrap">
        <div id="modifiers-bar" class="modifiers-bar"></div>
        <div id="phaser-container" class="phaser-container"></div>
        <div id="message-log" class="message-log"></div>
        <div class="controls-hint">WASD / Стрелки — ход. Клик по активному предмету — использовать.</div>
      </div>

      <div class="side-panel right-panel">
        <div class="panel-title">Активные предметы</div>
        <div id="active-list" class="active-list"></div>
        <div class="panel-title" style="margin-top:12px;">Статистика забега</div>
        <div id="run-stats" class="run-stats"></div>
      </div>
    </div>

    <div id="overlay" class="overlay hidden"></div>
  </div>
`;

const ui = new UIManager(state);

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'phaser-container',
  backgroundColor: '#1a1625',
  width: 520,
  height: 520,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 520,
    height: 520,
  },
  scene: [],
};

const game = new Phaser.Game(config);
const scene = new GameScene(state, ui);
game.scene.add('GameScene', scene, false);

ui.bind(state, scene, game);

function showMenu() {
  document.getElementById('menu-screen')!.classList.remove('hidden');
  document.getElementById('hud')!.classList.add('hidden');
  document.getElementById('main-layout')!.classList.add('hidden');
  ui.refreshMenu();
}

function showGame() {
  document.getElementById('menu-screen')!.classList.add('hidden');
  document.getElementById('hud')!.classList.remove('hidden');
  document.getElementById('main-layout')!.classList.remove('hidden');
}

document.getElementById('btn-new-run')!.addEventListener('click', () => {
  state.startRun();
  showGame();
  if (game.scene.isActive('GameScene')) {
    scene.scene.restart();
  } else {
    game.scene.start('GameScene');
  }
  ui.refreshAll();
});

document.getElementById('btn-how')!.addEventListener('click', () => {
  document.getElementById('how-panel')!.classList.toggle('hidden');
});

document.getElementById('btn-restart')!.addEventListener('click', () => {
  showMenu();
  if (game.scene.isActive('GameScene')) game.scene.stop('GameScene');
});

(window as any).__rogue2048 = { state, game, ui, showMenu, showGame };
showMenu();
