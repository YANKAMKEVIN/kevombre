import type { Game } from '../sim/game';
import { formatTime } from './format';

/** HUD DOM : mis à jour seulement quand une valeur change (pas de reflow inutile). */
export class Hud {
  readonly root: HTMLElement;
  private cache = new Map<string, string>();
  private toastTimer = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = `
      <div class="hud-tl">
        <div class="hud-level" data-k="level"></div>
        <div class="hud-obj" data-k="obj"></div>
      </div>
      <div class="hud-tr">
        <div class="hud-loot" data-k="loot"></div>
        <div class="hud-time" data-k="time"></div>
        <button class="hud-pause" data-action="pause" aria-label="Pause" data-testid="pause">❚❚</button>
      </div>
      <div class="hud-alarm" data-k="alarm">ALARME</div>
      <div class="hud-toast" data-k="toast"></div>
      <div class="hud-prompt" data-k="prompt"><span class="key" data-k="pkey">E</span><span data-k="plabel"></span><i data-k="pbar"></i></div>
      <div class="hud-bottom">
        <div class="hud-vis"><span class="eye">◉</span><div class="bar"><i data-k="vis"></i></div><span class="mode" data-k="mode"></span></div>
        <div class="hud-kit" data-k="kit"></div>
      </div>
      <div class="hud-aim" data-k="aim">Touchez l’endroit où lancer le caillou</div>`;
    parent.appendChild(this.root);
  }

  private el(k: string): HTMLElement {
    return this.root.querySelector(`[data-k="${k}"]`) as HTMLElement;
  }

  private set(k: string, html: string): void {
    if (this.cache.get(k) === html) return;
    this.cache.set(k, html);
    this.el(k).innerHTML = html;
  }

  private toggle(k: string, cls: string, on: boolean): void {
    const key = `${k}.${cls}`;
    const v = on ? '1' : '0';
    if (this.cache.get(key) === v) return;
    this.cache.set(key, v);
    this.el(k).classList.toggle(cls, on);
  }

  toast(text: string, seconds = 3): void {
    this.set('toast', text);
    this.toggle('toast', 'on', true);
    this.toastTimer = seconds;
  }

  reset(): void {
    this.cache.clear();
    this.toastTimer = 0;
    this.el('toast').classList.remove('on');
  }

  update(game: Game, dt: number, touch: boolean, aiming: boolean): void {
    this.set('level', game.level.def.name);
    const hasTarget = game.level.target !== null;
    this.set('obj', game.hasTarget || !hasTarget ? '➜ Rejoignez la sortie' : '◇ Volez la pièce maîtresse');
    this.set('loot', `<b>◆</b> ${game.lootTaken}/${game.lootTotal}`);
    this.set('time', formatTime(game.stats.time));
    this.toggle('alarm', 'on', game.alarm);
    const p = game.player;
    const label = p.actionLabel;
    this.toggle('prompt', 'on', label !== null);
    if (label) {
      this.set('plabel', label);
      this.set('pkey', touch ? '✋' : 'E');
      this.el('pbar').style.transform = `scaleX(${p.actionProgress.toFixed(3)})`;
    }
    const light = game.light.at(p.pos);
    this.el('vis').style.transform = `scaleX(${light.toFixed(2)})`;
    this.toggle('vis', 'hot', light > 0.5);
    const modes = { sneak: 'Discret', walk: 'Marche', run: 'Course' } as const;
    this.set('mode', modes[p.mode]);
    this.set(
      'kit',
      touch
        ? ''
        : `<span><kbd>F</kbd> Caillou ×${game.gadgets.pebbles}</span><span><kbd>R</kbd> Fumigène ×${game.gadgets.smoke}</span>`,
    );
    this.toggle('aim', 'on', aiming);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toggle('toast', 'on', false);
    }
  }
}
