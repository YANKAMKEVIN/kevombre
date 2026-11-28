import type { Game } from './sim/game';
import { parseReplay, ReplayPlayer, ReplayRecorder, serializeReplay, stateHash, type Replay } from './sim/replay';
import type { SimInput } from './sim/types';
import type { LevelDef } from './world/types';

/** Résultat de la vérification d'un rejeu regardé jusqu'au bout. */
export type ReplayCheck = 'faithful' | 'diverged' | 'unknown';

export type ImportResult = { ok: true; replay: Replay; levelIndex: number } | { ok: false; error: string };

/**
 * Enregistrement et lecture des rejeux côté interface.
 * Chaque partie jouée est enregistrée (entrées compressées par plages) ; depuis l'écran de fin,
 * on peut l'exporter en fichier. Un fichier importé est rejoué en direct, sans toucher à la progression.
 */
export class ReplayDesk {
  private recorder: ReplayRecorder | null = null;
  private player: ReplayPlayer | null = null;
  /** Dernier rejeu complet disponible à l'export (partie jouée ou rejeu regardé). */
  private last: Replay | null = null;

  get watching(): boolean {
    return this.player !== null;
  }

  get watchedReplay(): Replay | null {
    return this.player?.replay ?? null;
  }

  /** Nouvelle partie jouée : on enregistre ses entrées. */
  record(levelId: string, seed: number, dt: number): void {
    this.player = null;
    this.recorder = new ReplayRecorder(levelId, seed, dt);
    this.last = null;
  }

  /** Nouvelle partie regardée : les entrées viennent du fichier. */
  watch(replay: Replay): void {
    this.recorder = null;
    this.player = new ReplayPlayer(replay);
    this.last = replay;
  }

  stop(): void {
    this.recorder = null;
    this.player = null;
  }

  /** Entrée du pas : celle du rejeu si on regarde (null s'il est épuisé), sinon celle du joueur, enregistrée. */
  input(live: () => SimInput): SimInput | null {
    if (this.player) return this.player.next();
    const i = live();
    this.recorder?.push(i);
    return i;
  }

  /** La partie est finie : fige le rejeu à exporter et vérifie l'empreinte si on regardait. */
  finish(game: Game): ReplayCheck {
    if (this.recorder) {
      this.last = this.recorder.replay;
      this.recorder = null;
      return 'unknown';
    }
    const watched = this.player?.replay;
    if (!watched?.hash) return 'unknown';
    return stateHash(game) === watched.hash ? 'faithful' : 'diverged';
  }

  /** Texte à exporter, ou null si aucune partie terminée n'est disponible. */
  exportText(game: Game): string | null {
    if (!this.last) return null;
    if (this.last.hash) return JSON.stringify(this.last);
    return serializeReplay(this.last, game);
  }

  static fileName(levelId: string, date = new Date()): string {
    const pad = (n: number): string => String(n).padStart(2, '0');
    const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
    return `penombre-${levelId.replace(/[^a-z0-9-]/gi, '')}-${stamp}.json`;
  }

  /** Lit et valide un fichier de rejeu ; trouve le casse correspondant. */
  static parse(text: string, levels: readonly LevelDef[]): ImportResult {
    const replay = parseReplay(text);
    if (!replay) return { ok: false, error: 'Ce fichier n’est pas un rejeu de Pénombre valide.' };
    const levelIndex = levels.findIndex((l) => l.id === replay.level);
    if (levelIndex < 0) return { ok: false, error: 'Ce rejeu concerne un casse inconnu.' };
    return { ok: true, replay, levelIndex };
  }
}

/** Éléments DOM permanents : sélecteur de fichier caché et badge « Rejeu » pendant la lecture. */
export class ReplayDom {
  readonly input: HTMLInputElement;
  readonly badge: HTMLElement;

  constructor(root: HTMLElement, onText: (text: string) => void) {
    this.input = document.createElement('input');
    this.input.type = 'file';
    this.input.accept = '.json,application/json';
    this.input.hidden = true;
    this.input.dataset.testid = 'replay-file';
    this.input.setAttribute('aria-label', 'Fichier de rejeu');
    this.input.addEventListener('change', () => {
      const file = this.input.files?.[0];
      this.input.value = '';
      if (file) void file.text().then(onText, () => onText(''));
    });
    root.appendChild(this.input);
    this.badge = document.createElement('div');
    this.badge.className = 'replay-badge';
    this.badge.textContent = '▶ Rejeu';
    this.badge.setAttribute('role', 'status');
    this.badge.hidden = true;
    root.appendChild(this.badge);
  }

  pickFile(): void {
    this.input.click();
  }
}

/** Propose le texte en téléchargement (navigateur). */
export function downloadText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
