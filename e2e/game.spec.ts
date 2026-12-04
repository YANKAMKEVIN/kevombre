import { expect, test, type Page } from '@playwright/test';

import type {} from '../src/debug';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

const state = (page: Page): Promise<string> => page.evaluate(() => window.__kev!.state());

test('écran titre → carte → briefing → partie, sans erreur', async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.locator('.logo')).toBeVisible();
  await page.screenshot({ path: info.outputPath('titre.png') });
  await page.getByTestId('levels').click();
  await expect(page.getByTestId('level-0')).toBeVisible();
  await expect(page.getByTestId('level-1')).toBeDisabled();
  await page.getByTestId('level-0').click();
  await expect(page.locator('[data-screen=brief]')).toBeVisible();
  await page.getByTestId('start').click();
  expect(await state(page)).toBe('playing');
  await expect(page.locator('.hud-level')).toHaveText('La Galerie endormie');
  const before = await page.evaluate(() => window.__kev!.player());
  if (info.project.name === 'mobile') {
    await expect(page.getByTestId('btn-action')).toBeVisible();
    const zone = await page.getByTestId('stick-zone').boundingBox();
    const x = zone!.x + 80;
    const y = zone!.y + zone!.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 50, { steps: 5 });
    await page.waitForTimeout(700);
    await page.mouse.up();
  } else {
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(700);
    await page.keyboard.up('KeyS');
  }
  const after = await page.evaluate(() => window.__kev!.player());
  expect(after.y).toBeGreaterThan(before.y + 0.5);
  await page.screenshot({ path: info.outputPath('partie.png') });
  // Pause et reprise.
  await page.getByTestId('pause').click();
  expect(await state(page)).toBe('paused');
  await page.getByTestId('resume').click();
  expect(await state(page)).toBe('playing');
  expect(errors).toEqual([]);
});

test('parcours complet : le bot réussit les 6 casses et la progression est sauvegardée', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Parcours complet joué une fois, sur desktop');
  test.setTimeout(900_000);
  const errors = watchErrors(page);
  await page.goto('/');
  const n = await page.evaluate(() => window.__kev!.levels());
  for (let i = 0; i < n; i++) {
    let done = false;
    for (let seed = 1; seed <= 6 && !done; seed++) {
      await page.evaluate(
        ([lv, s]) => {
          window.__kev!.start(lv!, s);
          window.__kev!.bot(true, 16);
        },
        [i, seed],
      );
      await page.waitForFunction(() => ['result', 'caught'].includes(window.__kev!.state()), undefined, {
        timeout: 240_000,
        polling: 250,
      });
      done = (await state(page)) === 'result';
    }
    expect(done, `casse ${i + 1} réussi`).toBe(true);
    await expect(page.getByTestId('next')).toBeVisible();
    await page.screenshot({ path: info.outputPath(`resultat-${i + 1}.png`) });
  }
  await page.evaluate(() => window.__kev!.bot(false, 1));
  await page.getByTestId('next').click();
  await expect(page.locator('[data-screen=finale]')).toBeVisible();
  const stars = await page.evaluate(() => window.__kev!.status().stars);
  expect(stars.every((s) => s >= 1)).toBe(true);
  // La sauvegarde survit au rechargement.
  await page.reload();
  await page.getByTestId('levels').click();
  await expect(page.getByTestId(`level-${n - 1}`)).toBeEnabled();
  await expect(page.locator('.total')).not.toHaveText('★ 0/18');
  expect(errors).toEqual([]);
});

test('une sauvegarde corrompue ne casse pas le jeu', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kevombre.save', '{corrompu'));
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByTestId('play')).toHaveText(/Passer à l’acte/);
  expect(errors).toEqual([]);
});

test('localStorage indisponible : le jeu démarre et se joue quand même', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('bloqué', 'SecurityError');
      },
    });
  });
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByTestId('play')).toHaveText(/Passer à l’acte/);
  await page.evaluate(() => window.__kev!.start(0, 1));
  expect(await state(page)).toBe('playing');
  expect(errors).toEqual([]);
});

test('relancer juste après la fin ne ramène pas l’ancien écran de résultat', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'logique indépendante de l’appareil');
  await page.goto('/');
  await page.evaluate(() => {
    window.__kev!.start(0, 1);
    window.__kev!.bot(true, 16);
  });
  await page.waitForFunction(() => ['result', 'caught'].includes(window.__kev!.state()), undefined, { timeout: 120_000 });
  // Relance immédiate, avant l'affichage différé de l'écran de fin.
  await page.evaluate(() => {
    window.__kev!.bot(false, 1);
    window.__kev!.start(1, 1);
  });
  await page.waitForTimeout(1200);
  expect(await state(page)).toBe('playing');
  expect(await page.evaluate(() => window.__kev!.level())).toBe(1);
});

test('les Options ouvertes depuis la pause figent la partie (ni temps ni joueur ne bougent)', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'logique indépendante de l’appareil');
  await page.goto('/');
  await page.evaluate(() => window.__kev!.start(0, 1));
  await page.waitForTimeout(300);
  await page.getByTestId('pause').click();
  const before = await page.evaluate(() => ({ p: window.__kev!.player(), t: window.__kev!.status().time }));
  await page.getByRole('button', { name: 'Options' }).click();
  await expect(page.locator('[data-screen=options]')).toBeVisible();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  expect(await state(page)).toBe('paused');
  const after = await page.evaluate(() => ({ p: window.__kev!.player(), t: window.__kev!.status().time }));
  // Avant correction : la partie avançait en arrière-plan et le joueur partait en (-50, -50).
  expect(after).toEqual(before);
});
