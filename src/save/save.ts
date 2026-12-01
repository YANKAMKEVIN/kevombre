/**
 * Sauvegarde versionnée et robuste :
 * - enveloppe { v, sum, data } avec somme de contrôle FNV-1a ;
 * - migrations successives depuis les anciennes versions ;
 * - copie de secours écrite avant chaque sauvegarde ;
 * - validation stricte : toute donnée invalide est corrigée ou ignorée, jamais fatale.
 */
export const SAVE_VERSION = 3;
// Clés historiques conservées : renommer effacerait la progression des joueurs.
export const SAVE_KEY = 'kevombre.save';
export const BACKUP_KEY = 'kevombre.save.bak';
/** Sauvegarde illisible (corrompue ou d'une version future) mise de côté au lieu d'être écrasée. */
export const QUARANTINE_KEY = 'kevombre.save.unreadable';

export interface LevelRecord {
  stars: number;
  bestTime: number | null;
  ghost: boolean;
  allLoot: boolean;
}

export interface Settings {
  music: number;
  sfx: number;
  vibration: boolean;
  reducedMotion: boolean;
}

export interface SaveData {
  levels: Record<string, LevelRecord>;
  settings: Settings;
  /** Nombre total de casses réussis (statistique). */
  heists: number;
  createdAt: number;
  /** Premier geste fait (le guidage du premier casse ne revient plus). Ajouté en v3. */
  tutorialDone: boolean;
}

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const defaultSettings = (): Settings => ({ music: 0.6, sfx: 0.8, vibration: true, reducedMotion: false });
export const defaultSave = (now = 0): SaveData => ({
  levels: {},
  settings: defaultSettings(),
  heists: 0,
  createdAt: now,
  tutorialDone: false,
});

export function checksum(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

type Migration = (old: Record<string, unknown>) => Record<string, unknown>;

/** migrations[n] transforme la version n en version n+1. */
export const MIGRATIONS: Record<number, Migration> = {
  // v1 : { stars: { [id]: number }, volume: number }
  1: (old) => {
    const stars = (old.stars ?? {}) as Record<string, unknown>;
    const levels: Record<string, unknown> = {};
    for (const [id, s] of Object.entries(stars)) {
      const n = typeof s === 'number' ? s : 0;
      levels[id] = { stars: n, bestTime: null, ghost: n >= 3, allLoot: n >= 2 };
    }
    const vol = typeof old.volume === 'number' ? old.volume : 0.7;
    return { levels, settings: { music: vol, sfx: vol, vibration: true, reducedMotion: false }, heists: 0, createdAt: 0 };
  },
  // v2 -> v3 : drapeau du premier geste guidé. Un joueur qui a déjà un casse à son actif sait se déplacer.
  2: (old) => {
    const levels = old.levels && typeof old.levels === 'object' ? old.levels : {};
    return { ...old, tutorialDone: Object.keys(levels).length > 0 };
  },
};

const num = (v: unknown, lo: number, hi: number, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);

/** Valide et normalise des données quelconques en SaveData. */
export function sanitize(raw: unknown): SaveData {
  const base = defaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const levels: Record<string, LevelRecord> = {};
  if (r.levels && typeof r.levels === 'object') {
    for (const [id, rec] of Object.entries(r.levels as Record<string, unknown>)) {
      if (!/^[a-z0-9-]{1,32}$/.test(id) || !rec || typeof rec !== 'object') continue;
      const lr = rec as Record<string, unknown>;
      const bt = lr.bestTime;
      levels[id] = {
        stars: Math.round(num(lr.stars, 0, 3, 0)),
        bestTime: typeof bt === 'number' && Number.isFinite(bt) && bt > 0 ? bt : null,
        ghost: bool(lr.ghost, false),
        allLoot: bool(lr.allLoot, false),
      };
    }
  }
  const s = (r.settings ?? {}) as Record<string, unknown>;
  return {
    levels,
    settings: {
      music: num(s.music, 0, 1, base.settings.music),
      sfx: num(s.sfx, 0, 1, base.settings.sfx),
      vibration: bool(s.vibration, base.settings.vibration),
      reducedMotion: bool(s.reducedMotion, base.settings.reducedMotion),
    },
    heists: Math.round(num(r.heists, 0, 1e9, 0)),
    createdAt: num(r.createdAt, 0, 1e15, 0),
    tutorialDone: bool(r.tutorialDone, Object.keys(levels).length > 0),
  };
}

export function serialize(data: SaveData): string {
  const payload = JSON.stringify(data);
  return JSON.stringify({ v: SAVE_VERSION, sum: checksum(payload), data: payload });
}

/** Décode une enveloppe ; renvoie null si corrompue. Gère les migrations. */
export function deserialize(text: string | null): SaveData | null {
  if (!text) return null;
  let env: unknown;
  try {
    env = JSON.parse(text);
  } catch {
    return null;
  }
  if (!env || typeof env !== 'object') return null;
  const e = env as Record<string, unknown>;
  const v = e.v;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > SAVE_VERSION) return null;
  if (typeof e.data !== 'string' || e.sum !== checksum(e.data)) return null;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(e.data) as Record<string, unknown>;
  } catch {
    return null;
  }
  for (let ver = v; ver < SAVE_VERSION; ver++) {
    const m = MIGRATIONS[ver];
    if (!m) return null;
    data = m(data);
  }
  return sanitize(data);
}

export class SaveStore {
  data: SaveData;
  /** Origine de la dernière lecture, utile au diagnostic et aux tests. */
  loadedFrom: 'main' | 'backup' | 'default' = 'default';

  constructor(
    private readonly storage: StorageLike | null,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.data = this.load();
  }

  private read(key: string): string | null {
    try {
      return this.storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  load(): SaveData {
    const main = deserialize(this.read(SAVE_KEY));
    if (main) {
      this.loadedFrom = 'main';
      return main;
    }
    const bak = deserialize(this.read(BACKUP_KEY));
    if (bak) {
      this.loadedFrom = 'backup';
      return bak;
    }
    this.loadedFrom = 'default';
    return defaultSave(this.now());
  }

  save(): boolean {
    if (!this.storage) return false;
    try {
      const prev = this.read(SAVE_KEY);
      if (prev && deserialize(prev)) this.storage.setItem(BACKUP_KEY, prev);
      // Ne jamais détruire ce qu'on ne sait pas lire (ex. sauvegarde d'une version plus récente du jeu).
      else if (prev && this.read(QUARANTINE_KEY) === null) this.storage.setItem(QUARANTINE_KEY, prev);
      this.storage.setItem(SAVE_KEY, serialize(this.data));
      return true;
    } catch {
      return false;
    }
  }

  record(id: string): LevelRecord {
    return this.data.levels[id] ?? { stars: 0, bestTime: null, ghost: false, allLoot: false };
  }

  /** Enregistre un résultat en ne gardant que le meilleur. */
  submit(id: string, r: { stars: number; time: number; ghost: boolean; allLoot: boolean }): LevelRecord {
    const old = this.record(id);
    const rec: LevelRecord = {
      stars: Math.max(old.stars, r.stars),
      bestTime: old.bestTime === null ? r.time : Math.min(old.bestTime, r.time),
      ghost: old.ghost || r.ghost,
      allLoot: old.allLoot || r.allLoot,
    };
    this.data.levels[id] = rec;
    this.data.heists++;
    this.save();
    return rec;
  }

  isUnlocked(ids: readonly string[], index: number): boolean {
    if (index <= 0) return true;
    const prev = ids[index - 1];
    return prev !== undefined && this.record(prev).stars > 0;
  }

  reset(): void {
    this.data = defaultSave(this.now());
    this.save();
  }
}
