import { expect, test } from '@playwright/test';

import type {} from '../src/debug';
import { chevauchements } from './chevauchements';

// Écart 3 du comparatif top 10 : au premier casse, aucun texte n'en recouvre un autre, debout comme couché.
for (const vue of [
  { nom: 'debout', viewport: { width: 412, height: 915 } },
  { nom: 'couché', viewport: { width: 915, height: 412 } },
  { nom: 'petit debout', viewport: { width: 360, height: 640 } },
  { nom: 'petit couché', viewport: { width: 844, height: 390 } },
]) {
  test.describe(`téléphone ${vue.nom}`, () => {
    test.skip(({ isMobile }) => !isMobile, 'mesuré une fois, sur le projet mobile');
    test.use({ viewport: vue.viewport });

    test('premier casse : aucun texte superposé', async ({ page }) => {
      await page.goto('/');
      await page.getByTestId('play').tap();
      await page.getByTestId('start').tap();
      await expect.poll(() => page.evaluate(() => window.__kev!.state())).toBe('playing');
      await expect(page.getByTestId('coach')).toBeVisible();
      for (const t of [300, 1500, 4000]) {
        await page.waitForTimeout(t);
        expect(await chevauchements(page), `après ${t} ms`).toEqual([]);
      }
    });
  });
}
