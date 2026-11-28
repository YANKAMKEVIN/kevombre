import type { App } from './app';
import { InfiltrationBot } from './bot/bot';
import { LEVELS } from './world/levels';

declare global {
  interface Window {
    __kev?: KevApi;
  }
}

/** API de test exposée à Playwright : pilotage du bot et lecture de l'état. */
export interface KevApi {
  state(): string;
  level(): number;
  levels(): number;
  start(index: number, seed?: number): void;
  bot(on: boolean, speed?: number): void;
  status(): { status: string; time: number; loot: number; alarms: number; stars: number[] };
  save(): unknown;
  player(): { x: number; y: number };
  gadgets(): { pebbles: number; smoke: number };
  /** Vrai tant que la boucle demande des images (faux onglet caché). */
  loopActive(): boolean;
  /** Taille du canvas et DPR effectif (vérification du plafond sur mobile). */
  canvas(): { width: number; height: number; dpr: number };
}

export function installDebugApi(app: App): void {
  window.__kev = {
    state: () => app.state,
    level: () => app.levelIndex,
    levels: () => LEVELS.length,
    start: (i, seed) => app.startLevel(i, seed),
    bot: (on, speed = 1) => {
      app.bot = on ? new InfiltrationBot(app.game) : null;
      app.loop.speed = speed;
    },
    status: () => ({
      status: app.game.status,
      time: app.game.stats.time,
      loot: app.game.lootTaken,
      alarms: app.game.stats.alarms,
      stars: LEVELS.map((l) => app.save.record(l.id).stars),
    }),
    save: () => app.save.data,
    player: () => ({ ...app.game.player.pos }),
    gadgets: () => ({ ...app.game.gadgets }),
    loopActive: () => app.loop.active,
    canvas: () => ({ width: app.renderer.canvas.width, height: app.renderer.canvas.height, dpr: app.renderer.dpr }),
  };
}
