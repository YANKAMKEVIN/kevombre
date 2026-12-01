import { describe, expect, it } from 'vitest';
import {
  BACKUP_KEY,
  checksum,
  QUARANTINE_KEY,
  defaultSave,
  deserialize,
  sanitize,
  SAVE_KEY,
  SAVE_VERSION,
  SaveStore,
  serialize,
  type StorageLike,
} from '../src/save/save';

class MemStorage implements StorageLike {
  m = new Map<string, string>();
  fail = false;
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (this.fail) throw new Error('quota');
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
}

describe('sauvegarde', () => {
  it('aller-retour sérialisation', () => {
    const d = defaultSave(5);
    d.levels.galerie = { stars: 3, bestTime: 42.5, ghost: true, allLoot: true };
    expect(deserialize(serialize(d))).toEqual(d);
  });
  it('rejette une somme de contrôle invalide, du JSON cassé, une version future', () => {
    const env = JSON.parse(serialize(defaultSave()));
    env.data = env.data.replace('0.6', '0.7');
    expect(deserialize(JSON.stringify(env))).toBeNull();
    expect(deserialize('{pas du json')).toBeNull();
    expect(deserialize(null)).toBeNull();
    const fut = JSON.parse(serialize(defaultSave()));
    fut.v = SAVE_VERSION + 1;
    expect(deserialize(JSON.stringify(fut))).toBeNull();
  });
  it('migre une sauvegarde v1', () => {
    const v1 = JSON.stringify({ stars: { galerie: 3, hotel: 1 }, volume: 0.3 });
    const text = JSON.stringify({ v: 1, sum: checksum(v1), data: v1 });
    const d = deserialize(text)!;
    expect(d.levels.galerie).toEqual({ stars: 3, bestTime: null, ghost: true, allLoot: true });
    expect(d.levels.hotel!.stars).toBe(1);
    expect(d.settings.music).toBe(0.3);
  });
  it('sanitize corrige les valeurs aberrantes', () => {
    const d = sanitize({
      levels: { galerie: { stars: 9, bestTime: -3 }, 'BAD ID!': { stars: 1 }, x: 'nope' },
      settings: { music: 5, sfx: 'fort', vibration: 'oui' },
      heists: -2,
    });
    expect(d.levels.galerie).toEqual({ stars: 3, bestTime: null, ghost: false, allLoot: false });
    expect(Object.keys(d.levels)).toEqual(['galerie']);
    expect(d.settings.music).toBe(1);
    expect(d.settings.sfx).toBe(0.8);
    expect(d.settings.vibration).toBe(true);
    expect(d.heists).toBe(0);
    expect(sanitize(null)).toEqual(defaultSave());
  });
  it('garde le meilleur résultat et débloque le niveau suivant', () => {
    const s = new SaveStore(new MemStorage());
    expect(s.isUnlocked(['a', 'b'], 1)).toBe(false);
    s.submit('a', { stars: 3, time: 50, ghost: true, allLoot: true });
    s.submit('a', { stars: 1, time: 40, ghost: false, allLoot: false });
    expect(s.record('a')).toEqual({ stars: 3, bestTime: 40, ghost: true, allLoot: true });
    expect(s.isUnlocked(['a', 'b'], 1)).toBe(true);
    expect(s.data.heists).toBe(2);
  });
  it('persiste et recharge, avec copie de secours', () => {
    const mem = new MemStorage();
    const s = new SaveStore(mem);
    s.submit('a', { stars: 2, time: 10, ghost: false, allLoot: true });
    s.submit('b', { stars: 1, time: 20, ghost: false, allLoot: false });
    expect(mem.getItem(BACKUP_KEY)).not.toBeNull();
    const again = new SaveStore(mem);
    expect(again.loadedFrom).toBe('main');
    expect(again.record('b').stars).toBe(1);
  });
  it('se rabat sur la copie de secours si la principale est corrompue', () => {
    const mem = new MemStorage();
    const s = new SaveStore(mem);
    s.submit('a', { stars: 2, time: 10, ghost: false, allLoot: true });
    s.submit('b', { stars: 1, time: 20, ghost: false, allLoot: false });
    mem.setItem(SAVE_KEY, 'corrompu');
    const r = new SaveStore(mem);
    expect(r.loadedFrom).toBe('backup');
    expect(r.record('a').stars).toBe(2);
  });
  it('survit à un stockage absent ou plein', () => {
    const none = new SaveStore(null);
    expect(none.save()).toBe(false);
    expect(none.loadedFrom).toBe('default');
    const mem = new MemStorage();
    const s = new SaveStore(mem);
    mem.fail = true;
    expect(s.save()).toBe(false);
    const throwing: StorageLike = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(new SaveStore(throwing).loadedFrom).toBe('default');
  });
  it('reset efface la progression', () => {
    const s = new SaveStore(new MemStorage());
    s.submit('a', { stars: 2, time: 10, ghost: false, allLoot: true });
    s.reset();
    expect(s.record('a').stars).toBe(0);
  });
  it('met de côté une sauvegarde illisible (version future) au lieu de l’écraser', () => {
    const mem = new MemStorage();
    const fut = JSON.parse(serialize(defaultSave()));
    fut.v = SAVE_VERSION + 1;
    const futureText = JSON.stringify(fut);
    mem.setItem(SAVE_KEY, futureText);
    const s = new SaveStore(mem);
    expect(s.loadedFrom).toBe('default');
    s.submit('a', { stars: 1, time: 10, ghost: false, allLoot: false });
    expect(mem.getItem(QUARANTINE_KEY)).toBe(futureText);
    expect(new SaveStore(mem).record('a').stars).toBe(1);
    // La quarantaine n'est écrite qu'une fois : une seconde sauvegarde ne l'écrase pas.
    mem.setItem(SAVE_KEY, '{cassé');
    s.save();
    expect(mem.getItem(QUARANTINE_KEY)).toBe(futureText);
  });
  it('résiste aux valeurs empoisonnées (prototype, NaN, Infinity)', () => {
    const d = sanitize(
      JSON.parse(
        '{"levels":{"__proto__":{"stars":3},"galerie":{"stars":2,"bestTime":1e999}},"settings":{"music":null},"heists":1e999}',
      ),
    );
    expect(Object.keys(d.levels)).toEqual(['galerie']);
    expect(d.levels.galerie!.bestTime).toBeNull();
    expect(d.settings.music).toBe(0.6);
    expect(Number.isFinite(d.heists)).toBe(true);
    expect(({} as Record<string, unknown>).stars).toBeUndefined();
  });
  it('un aller-retour complet passe par la migration puis se réécrit en version courante', () => {
    const mem = new MemStorage();
    const v1 = JSON.stringify({ stars: { galerie: 2 }, volume: 0.5 });
    mem.setItem(SAVE_KEY, JSON.stringify({ v: 1, sum: checksum(v1), data: v1 }));
    const s = new SaveStore(mem);
    expect(s.record('galerie').stars).toBe(2);
    s.save();
    expect(JSON.parse(mem.getItem(SAVE_KEY)!).v).toBe(SAVE_VERSION);
    expect(new SaveStore(mem).record('galerie').stars).toBe(2);
  });
  it('migre une sauvegarde v2 : le premier geste guidé est acquis pour qui a déjà joué, pas pour un nouveau', () => {
    const v2 = (data: object): string => {
      const payload = JSON.stringify(data);
      return JSON.stringify({ v: 2, sum: checksum(payload), data: payload });
    };
    const settings = { music: 0.6, sfx: 0.8, vibration: true, reducedMotion: false };
    const veteran = deserialize(
      v2({ levels: { galerie: { stars: 1, bestTime: 50, ghost: false, allLoot: false } }, settings, heists: 1, createdAt: 3 }),
    )!;
    expect(veteran.tutorialDone).toBe(true);
    expect(veteran.levels.galerie!.stars).toBe(1);
    expect(veteran.heists).toBe(1);
    const fresh = deserialize(v2({ levels: {}, settings, heists: 0, createdAt: 3 }))!;
    expect(fresh.tutorialDone).toBe(false);
    expect(SAVE_VERSION).toBe(3);
  });
  it('le drapeau du premier geste survit à la sauvegarde et se corrige s’il est abîmé', () => {
    const d = defaultSave(1);
    expect(d.tutorialDone).toBe(false);
    d.tutorialDone = true;
    expect(deserialize(serialize(d))!.tutorialDone).toBe(true);
    expect(sanitize({ levels: {}, tutorialDone: 'oui' }).tutorialDone).toBe(false);
  });
});
