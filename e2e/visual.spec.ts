import { expect, test, type Page } from '@playwright/test';

import type {} from '../src/debug';

/**
 * Captures de référence (régression visuelle) des écrans du jeu.
 * Le canvas vivant (gardes en ronde derrière les menus) est caché : on compare l'interface.
 * Régénérer après un changement voulu : `npx playwright test visual --update-snapshots`, puis relire les images.
 */
async function ready(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  // Les illustrations de fond (CSS) doivent être chargées.
  await page.waitForLoadState('networkidle');
}

async function shot(page: Page, name: string): Promise<void> {
  await ready(page);
  // Souris hors de l'interface : aucun bouton survolé.
  await page.mouse.move(1, 1);
  // Le cadenas 🔒 dépend de la police emoji du système (absente ici, en couleur sur la CI) : masqué.
  await expect(page).toHaveScreenshot(`${name}.png`, { mask: [page.locator('.card.locked .card-time')] });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  // On vérifie que le serveur sert bien Pénombre (machine partagée).
  await expect(page).toHaveTitle('Pénombre');
  await expect(page.locator('.logo')).toBeVisible();
  // Le canvas couvre tout l'écran (un masque cacherait l'interface) : on le rend invisible.
  await page.addStyleTag({
    content:
      'canvas.game { visibility: hidden !important; } *, *::before, *::after { animation: none !important; transition: none !important; }' +
      // Sous-titres des cartes sur une ligne : un pixel de largeur de texte en plus ou en moins
      // (rendu des polices de la CI) ne doit pas changer les retours à la ligne.
      ' .card-sub { white-space: nowrap; overflow: hidden; }',
  });
});

test('titre, carte, briefing et options', async ({ page }) => {
  await shot(page, 'titre');
  await page.getByTestId('levels').click();
  await expect(page.getByTestId('level-0')).toBeVisible();
  await shot(page, 'carte');
  await page.getByTestId('level-0').click();
  await expect(page.locator('[data-screen=brief]')).toBeVisible();
  await shot(page, 'briefing');
  await page.evaluate(() => window.__kev!.show('options'));
  await expect(page.locator('[data-screen=options]')).toBeVisible();
  await shot(page, 'options');
});

test('pause, résultat et épilogue', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'écrans de partie : desktop seulement');
  await page.evaluate(() => window.__kev!.start(0, 1));
  await page.getByTestId('pause').click();
  await expect(page.locator('[data-screen=pause]')).toBeVisible();
  await shot(page, 'pause');
  // Partie déterministe (graine 1, bot dès le premier pas) : le résultat est toujours le même.
  await page.evaluate(() => {
    window.__kev!.start(0, 1);
    window.__kev!.bot(true, 16);
  });
  await page.waitForFunction(() => window.__kev!.state() === 'result', undefined, { timeout: 120_000, polling: 200 });
  await page.evaluate(() => window.__kev!.bot(false, 1));
  await expect(page.getByTestId('next')).toBeVisible();
  await shot(page, 'resultat');
  await page.evaluate(() => window.__kev!.show('finale'));
  await expect(page.locator('[data-screen=finale]')).toBeVisible();
  await shot(page, 'epilogue');
});

test('refus d’un fichier de rejeu', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop seulement');
  await page.getByTestId('levels').click();
  await page.getByTestId('replay-file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('?') });
  await expect(page.getByTestId('notice')).toBeVisible();
  await shot(page, 'carte-refus');
});

test('pris la main dans le sac', async ({ page }) => {
  await page.evaluate(() => window.__kev!.start(0, 1));
  await page.evaluate(() => window.__kev!.show('caught'));
  await expect(page.getByTestId('retry')).toBeVisible();
  await shot(page, 'pris');
});

test('téléphone couché : briefing, pris et options', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'mobile seulement');
  await page.setViewportSize({ width: 915, height: 412 });
  await page.getByTestId('play').tap();
  await expect(page.locator('[data-screen=brief]')).toBeVisible();
  await shot(page, 'couche-briefing');
  await page.evaluate(() => window.__kev!.start(0, 1));
  await page.evaluate(() => window.__kev!.show('caught'));
  await expect(page.getByTestId('retry')).toBeVisible();
  await shot(page, 'couche-pris');
  await page.evaluate(() => window.__kev!.show('options'));
  await expect(page.locator('[data-screen=options]')).toBeVisible();
  await shot(page, 'couche-options');
});

test('petit téléphone (320×568) : briefing défilé, boutons collés en bas', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'mobile seulement');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByTestId('play').tap();
  await expect(page.locator('[data-screen=brief]')).toBeVisible();
  await page.locator('.ui .screen').evaluate((e) => (e.scrollTop = 1e4));
  await shot(page, 'petit-briefing');
});
