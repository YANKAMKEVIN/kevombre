import { bindAppEvents } from './appEvents';
import { AudioEngine } from './audio/audio';
import { InfiltrationBot } from './bot/bot';
import { FixedLoop, SIM_DT } from './core/loop';
import { InputState } from './input/input';
import { TouchControls } from './input/touch';
import { Renderer } from './render/renderer';
import { RenderCadence } from './render/cadence';
import { downloadText, ReplayDesk, ReplayDom, type ReplayCheck } from './replays';
import { SaveStore, type StorageLike } from './save/save';
import { Game } from './sim/game';
import type { Replay } from './sim/replay';
import { scoreHeist, type HeistResult } from './sim/score';
import { idleInput, type GameEvent } from './sim/types';
import { Coach } from './ui/coach';
import type { GuideContext } from './ui/guide';
import { Hud } from './ui/hud';
import { escapeAction, focusTarget } from './ui/menuKeys';
import { caughtReason, titleSeed, winTitle } from './ui/praise';
import * as S from './ui/screens';
import type { JeuNatif } from './native/natif';
import type { ActionRetour, EtatRetour } from './native/retour';
import { parseLevel } from './world/level';
import { LEVELS } from './world/levels';

export type AppState = 'title' | 'levels' | 'brief' | 'options' | 'playing' | 'paused' | 'caught' | 'result' | 'finale';

function safeStorage(): StorageLike | null {
  try {
    const k = '__kev_probe';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Écran tactile : téléphone ou tablette, et toujours dans l'appli Android (certaines WebView annoncent un pointeur fin). */
function tactile(): boolean {
  return matchMedia('(pointer: coarse)').matches || document.documentElement.classList.contains('natif');
}

/** Chef d'orchestre : écrans, boucle, entrées, rendu, audio et sauvegarde. */
export class App implements JeuNatif {
  state: AppState = 'title';
  readonly save = new SaveStore(safeStorage());
  readonly input = new InputState();
  readonly audio = new AudioEngine();
  readonly renderer: Renderer;
  readonly hud: Hud;
  readonly touch: TouchControls;
  /** Premier geste guidé (premier casse, première fois). */
  readonly coach: Coach;
  private readonly guide: GuideContext = {
    tutorialDone: false,
    levelIndex: 0,
    playing: false,
    spectating: false,
    touch: false,
    moved: 0,
  };
  /** Point de départ de l'Ombre (distance parcourue pour le premier geste). */
  private readonly spawn = { x: 0, y: 0 };
  /** Pourquoi le dernier casse a échoué. */
  private caughtWhy = caughtReason({ lit: false, running: false, alarm: false });
  readonly loop: FixedLoop;
  game: Game;
  levelIndex = 0;
  lastResult: HeistResult | null = null;
  bot: InfiltrationBot | null = null;
  /** Enregistrement de la partie en cours, ou lecture d'un rejeu importé. */
  readonly replays = new ReplayDesk();
  replayCheck: ReplayCheck = 'unknown';
  /** Message à afficher une fois sur la carte des casses (import refusé…). */
  private notice = '';
  private readonly replayDom: ReplayDom;
  private ui: HTMLElement;
  private optionsReturn: AppState = 'title';
  private attempt = 0;
  /** Écran de fin affiché avec un léger délai (annulé si on relance entre-temps). */
  private pendingScreen: number | null = null;
  private readonly renderCadence = new RenderCadence();

  constructor(root: HTMLElement) {
    const canvas = document.createElement('canvas');
    canvas.className = 'game';
    root.appendChild(canvas);
    this.renderer = new Renderer(canvas);
    this.hud = new Hud(root);
    this.touch = new TouchControls(root, this.input, {
      onThrowButton: () => this.throwButton(),
      onAimTap: (x, y) => this.input.queueThrow(this.renderer.screenToWorld(x, y)),
      onPause: () => this.pause(),
    });
    this.coach = new Coach(root);
    this.ui = document.createElement('div');
    this.ui.className = 'ui';
    root.appendChild(this.ui);
    this.replayDom = new ReplayDom(root, (text) => this.importReplay(text));
    this.game = new Game(parseLevel(LEVELS[0]!), 7);
    this.applySettings();
    bindAppEvents(this, canvas, this.ui);
    this.loop = new FixedLoop(
      (dt) => this.step(dt),
      (_a, frameDt) => this.frame(frameDt),
    );
    this.show('title');
    this.loop.start();
    this.loop.setSuspended(document.hidden);
  }

  /** Bouton retour d'Android : voir actionRetour(). */
  etatRetour(): EtatRetour {
    return { ecran: this.state };
  }

  /** Même chemin qu'Échap au clavier (pause, reprise, écran précédent). */
  retour(a: Exclude<ActionRetour, 'quitter'>): void {
    if (a !== 'echap') return;
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
    else {
      const back = escapeAction(this.state);
      if (back) this.action(back);
    }
  }

  /**
   * Appli en arrière-plan (onglet caché, ou appli Android derrière : sa WebView ne prévient pas
   * toujours par visibilitychange) : le casse se met en pause, plus d'image ni de son.
   */
  veille(cachee: boolean): void {
    if (cachee && this.state === 'playing') this.pause();
    this.loop.setSuspended(cachee);
    this.audio.sleep(cachee);
  }

  applySettings(): void {
    const s = this.save.data.settings;
    this.audio.musicVolume = s.music;
    this.audio.sfxVolume = s.sfx;
    this.audio.applyVolumes();
    document.documentElement.classList.toggle('reduced-motion', s.reducedMotion);
  }

  private throwButton(): void {
    if (this.state !== 'playing' || this.game.gadgets.pebbles <= 0) return;
    this.input.aiming = !this.input.aiming;
  }

  action(name: string, el?: HTMLElement): void {
    switch (name) {
      case 'play':
        this.brief(this.nextIndex());
        break;
      case 'levels':
        this.show('levels');
        break;
      case 'title':
        this.show('title');
        break;
      case 'brief':
        this.brief(Number(el?.dataset.level ?? 0));
        break;
      case 'start':
      case 'restart':
        this.startLevel(this.levelIndex);
        break;
      case 'next':
        this.brief(Math.min(LEVELS.length - 1, this.levelIndex + 1));
        break;
      case 'finale':
        this.show('finale');
        break;
      case 'pause':
        this.pause();
        break;
      case 'resume':
        this.resume();
        break;
      case 'options':
        this.optionsReturn = this.state;
        this.show('options');
        break;
      case 'back':
        this.show(this.optionsReturn === 'options' ? 'title' : this.optionsReturn);
        break;
      case 'export-replay':
        this.exportReplay();
        break;
      case 'import-replay':
        this.replayDom.pickFile();
        break;
      case 'reset-save':
        this.save.reset();
        this.applySettings();
        this.show('options');
        break;
    }
  }

  /** Dernier casse débloqué : celui que propose le bouton principal de l'accueil. */
  private nextIndex(): number {
    const ids = LEVELS.map((l) => l.id);
    let next = 0;
    for (let i = 0; i < LEVELS.length; i++) if (this.save.isUnlocked(ids, i)) next = i;
    return next;
  }

  brief(index: number): void {
    this.levelIndex = index;
    this.game = new Game(parseLevel(LEVELS[index]!), 7);
    this.renderer.resetCamera(this.game);
    this.show('brief');
  }

  startLevel(index: number, seed?: number): void {
    this.attempt++;
    const s = seed ?? 1000 + this.attempt;
    this.replays.record(LEVELS[index]!.id, s, SIM_DT);
    this.begin(index, s);
    this.hud.toast(LEVELS[index]!.brief[0] ?? '', 4);
  }

  /** Regarde un rejeu importé (la progression n'est pas modifiée). */
  watchReplay(replay: Replay, index: number): void {
    this.bot = null;
    this.replays.watch(replay);
    this.begin(index, replay.seed);
    this.hud.toast('Rejeu : regarde la partie. Échap pour la pause.', 4);
  }

  /** Lit un fichier de rejeu : le regarde s'il est valide, sinon explique pourquoi sur la carte. */
  importReplay(text: string): void {
    const r = ReplayDesk.parse(text, LEVELS);
    if (r.ok) this.watchReplay(r.replay, r.levelIndex);
    else {
      this.notice = r.error;
      this.show('levels');
    }
  }

  private exportReplay(): void {
    const text = this.replays.exportText(this.game);
    if (text) downloadText(ReplayDesk.fileName(LEVELS[this.levelIndex]!.id), text);
  }

  private begin(index: number, seed: number): void {
    this.cancelPending();
    this.levelIndex = index;
    this.replayCheck = 'unknown';
    this.game = new Game(parseLevel(LEVELS[index]!), seed);
    this.renderer.resetCamera(this.game);
    this.renderer.fx.ripples = [];
    this.spawn.x = this.game.player.pos.x;
    this.spawn.y = this.game.player.pos.y;
    this.input.clear();
    this.hud.reset();
    if (this.bot) this.bot = new InfiltrationBot(this.game);
    this.show('playing');
  }

  pause(): void {
    if (this.state !== 'playing') return;
    this.input.clear();
    this.show('paused');
  }

  resume(): void {
    if (this.state === 'paused') this.show('playing');
  }

  private showLater(state: AppState, ms: number): void {
    this.cancelPending();
    this.pendingScreen = window.setTimeout(() => {
      this.pendingScreen = null;
      this.show(state);
    }, ms);
  }

  private cancelPending(): void {
    if (this.pendingScreen !== null) window.clearTimeout(this.pendingScreen);
    this.pendingScreen = null;
  }

  show(state: AppState): void {
    this.cancelPending();
    this.renderCadence.invalidate();
    this.state = state;
    const playing = state === 'playing';
    this.hud.root.style.display = playing ? '' : 'none';
    // Lu une fois par écran (et non à chaque image) : le guidage montre le joystick ou les touches.
    this.guide.touch = playing && tactile();
    this.touch.setVisible(playing && !this.replays.watching && this.guide.touch);
    document.body.dataset.state = state;
    if (state === 'title' || state === 'levels' || state === 'brief' || state === 'finale') this.replays.stop();
    this.replayDom.badge.hidden = !this.replays.watching || (!playing && state !== 'paused');
    const replay = { watching: this.replays.watching, check: this.replayCheck };
    const notice = this.notice;
    this.notice = '';
    const total = LEVELS.reduce((s, l) => s + this.save.record(l.id).stars, 0);
    const html: Record<AppState, string> = {
      title: S.titleScreen(Object.keys(this.save.data.levels).length > 0, {
        index: this.nextIndex(),
        name: LEVELS[this.nextIndex()]!.name,
      }),
      levels: S.levelsScreen(LEVELS, this.save, notice),
      brief: S.briefScreen(LEVELS[this.levelIndex]!, this.levelIndex),
      options: S.optionsScreen(this.save),
      playing: '',
      paused: S.pauseScreen(),
      caught: S.caughtScreen(replay, this.caughtWhy),
      result: this.lastResult
        ? S.resultScreen(
            LEVELS[this.levelIndex]!,
            this.lastResult,
            this.levelIndex < LEVELS.length - 1,
            this.newRecord,
            replay,
            winTitle(titleSeed(this.levelIndex, this.save.data.heists, this.lastResult.time)),
            LEVELS[this.levelIndex + 1]?.name ?? null,
          )
        : '',
      finale: S.finaleScreen(total, LEVELS.length * 3),
    };
    this.ui.innerHTML = html[state];
    // Clavier : chaque écran s'ouvre sur son bouton principal (plus besoin de Tab à chaque écran).
    // Petit écran : si ce bouton est sous le pli (dernier casse de la carte), l'écran défile jusqu'à lui.
    const first = playing ? null : focusTarget(this.ui);
    first?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: 'nearest' });
  }

  private newRecord = false;

  /**
   * Mode vitrine : le niveau vit en arrière-plan des menus. Jamais pendant une partie,
   * y compris dans les Options ouvertes depuis la pause (sinon la partie avançait en douce
   * et le joueur était téléporté hors de la carte).
   */
  private get attract(): boolean {
    const s = this.state;
    if (s === 'options') return this.optionsReturn !== 'paused';
    return s === 'title' || s === 'levels' || s === 'brief' || s === 'finale';
  }

  private step(dt: number): void {
    const g = this.game;
    if (this.state === 'playing') {
      const input = this.replays.input(() => (this.bot ? this.bot.next(dt) : this.input.sample()));
      if (!input) {
        // Rejeu tronqué : il s'arrête avant la fin de la partie.
        this.notice = 'Le rejeu s’arrête avant la fin du casse.';
        this.show('levels');
        return;
      }
      g.step(input, this.replays.watchedReplay?.dt ?? dt);
      if (g.status === 'caught') this.onCaught();
      else if (g.status === 'escaped') this.onEscaped();
    } else if (this.attract) {
      // Écrans de menu : le niveau vit en arrière-plan (gardes en ronde).
      g.step(idleInput(), dt);
      g.player.pos = { x: -50, y: -50 };
    }
  }

  private onCaught(): void {
    const g = this.game;
    this.caughtWhy = caughtReason({ lit: g.light.at(g.player.pos) > 0.5, running: g.player.mode === 'run', alarm: g.alarm });
    this.replayCheck = this.replays.finish(this.game);
    this.vibrate([60, 40, 120]);
    this.state = 'caught';
    this.showLater('caught', 700);
  }

  private onEscaped(): void {
    const def = LEVELS[this.levelIndex]!;
    const r = scoreHeist(this.game);
    const watching = this.replays.watching;
    this.replayCheck = this.replays.finish(this.game);
    const prev = this.save.record(def.id).bestTime;
    this.newRecord = !watching && (prev === null || r.time < prev);
    // Un rejeu regardé ne compte pas dans la progression.
    if (!watching) this.save.submit(def.id, r);
    this.lastResult = r;
    this.vibrate([30, 30, 30]);
    this.state = 'result';
    this.showLater('result', 600);
  }

  private vibrate(p: number[]): void {
    if (this.save.data.settings.vibration && 'vibrate' in navigator) {
      try {
        navigator.vibrate(p);
      } catch {
        /* ignoré */
      }
    }
  }

  private dispatch(e: GameEvent): void {
    this.renderer.fx.onEvent(e);
    this.audio.onEvent(e, this.game.player.pos);
    if (this.state !== 'playing') return;
    if (e.type === 'target') this.hud.toast('Pièce maîtresse volée ! File vers la sortie.', 3.5);
    else if (e.type === 'alarm') {
      this.hud.toast('Alarme ! Cache-toi, elle finira par retomber.', 3);
      this.vibrate([80]);
    } else if (e.type === 'takedown') this.hud.toast('Garde neutralisé… pour un moment.', 2);
    else if (e.type === 'unlock') this.hud.toast('Grille crochetée.', 1.5);
  }

  /** Main fantôme du premier casse : cachée dès le premier pas, et pour de bon (sauvegarde). */
  private updateGuide(): void {
    const c = this.guide;
    const p = this.game.player.pos;
    c.tutorialDone = this.save.data.tutorialDone;
    c.levelIndex = this.levelIndex;
    c.playing = this.state === 'playing';
    c.spectating = this.bot !== null || this.replays.watching;
    c.moved = Math.hypot(p.x - this.spawn.x, p.y - this.spawn.y);
    if (this.coach.update(c)) {
      this.save.data.tutorialDone = true;
      this.save.save();
    }
  }

  private frame(dt: number): void {
    const g = this.game;
    for (const e of g.drainEvents()) this.dispatch(e);
    const attract = this.attract;
    const aim = this.input.aiming ? (this.input.cursor ?? null) : null;
    const frameDt = this.renderCadence.next(dt, this.state === 'playing');
    if (frameDt !== null) {
      this.renderer.render(g, this.state === 'paused' ? 0 : frameDt, {
        aim,
        attract,
        reducedMotion: this.save.data.settings.reducedMotion,
      });
    }
    this.updateGuide();
    if (this.state === 'playing') {
      const touch = this.input.lastDevice === 'touch';
      this.hud.update(g, dt, touch, this.input.aiming);
      this.touch.pebbleCount.textContent = String(g.gadgets.pebbles);
      this.touch.smokeCount.textContent = String(g.gadgets.smoke);
      this.touch.actionBtn.classList.toggle('ready', g.player.actionLabel !== null);
    }
    this.audio.update(dt, g.danger, g.alarm, this.state === 'playing');
  }
}
