import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Écart 5 du comparatif top 10 : un seul registre, le tutoiement, partout où le joueur lit.
 * On cherche dans les chaînes du code (hors commentaires) les marques du vouvoiement.
 */
const VOUVOIEMENT = /\b(vous|votre|vos)\b|\b(?!(?:assez|chez|nez|rez)\b)[a-zéèêàçîôû]{2,}ez\b/i;

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? fichiers(p) : /\.(ts|html)$/.test(n) ? [p] : [];
  });
}

describe('tutoiement', () => {
  it('aucun texte du jeu ne vouvoie le joueur', () => {
    const trouves: string[] = [];
    for (const f of [...fichiers('src'), 'index.html']) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((ligne, i) => {
          const code = ligne.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '');
          if (VOUVOIEMENT.test(code)) trouves.push(`${f}:${i + 1} ${code.trim().slice(0, 80)}`);
        });
    }
    expect(trouves).toEqual([]);
  });
});
