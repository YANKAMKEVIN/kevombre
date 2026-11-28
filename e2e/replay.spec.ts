import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

import type {} from '../src/debug';

/** Export d'un rejeu depuis l'écran de fin, puis import depuis la carte et lecture vérifiée. */
test.describe('rejeux depuis l’interface', () => {
  test.skip(({ isMobile }) => isMobile, 'logique indépendante de l’appareil (desktop)');

  const state = (page: Page): Promise<string> => page.evaluate(() => window.__kev!.state());

  async function finishWithBot(page: Page, level: number, seed: number): Promise<void> {
    await page.evaluate(
      ([lv, s]) => {
        window.__kev!.start(lv!, s);
        window.__kev!.bot(true, 16);
      },
      [level, seed],
    );
    await page.waitForFunction(() => ['result', 'caught'].includes(window.__kev!.state()), undefined, {
      timeout: 120_000,
      polling: 200,
    });
    await page.evaluate(() => window.__kev!.bot(false, 1));
  }

  test('exporter le rejeu d’une partie, le réimporter et le regarder : même partie, progression intacte', async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await finishWithBot(page, 0, 1);
    expect(await state(page)).toBe('result');
    const played = await page.evaluate(() => window.__kev!.status());
    // Export : un vrai téléchargement de fichier JSON.
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-replay').click()]);
    expect(download.suggestedFilename()).toMatch(/^penombre-[a-z0-9-]+-\d{8}-\d{4}\.json$/);
    const file = info.outputPath('rejeu.json');
    await download.saveAs(file);
    const text = await readFile(file, 'utf8');
    const json = JSON.parse(text) as { v: number; seed: number; hash: string; outcome: string };
    expect(json).toMatchObject({ v: 1, seed: 1, outcome: 'escaped' });
    expect(json.hash).toMatch(/^[0-9a-f]{8}$/);

    // Nouvelle visite : on regarde le rejeu depuis la carte des casses.
    await page.reload();
    const saveBefore = await page.evaluate(() => JSON.stringify(window.__kev!.save()));
    await page.getByTestId('levels').click();
    await expect(page.getByTestId('import-replay')).toBeVisible();
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('import-replay').click();
    await (
      await chooser
    ).setFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/json',
      buffer: Buffer.from(text),
    });
    await expect.poll(() => state(page)).toBe('playing');
    await expect(page.locator('.replay-badge')).toBeVisible();
    // Le clavier n'a aucun effet pendant un rejeu.
    await page.keyboard.down('KeyD');
    await page.evaluate(() => window.__kev!.bot(false, 16));
    await page.waitForFunction(() => window.__kev!.state() === 'result', undefined, { timeout: 120_000, polling: 200 });
    await page.keyboard.up('KeyD');
    await expect(page.getByTestId('replay-check')).toContainText('Rejeu fidèle');
    await expect(page.locator('.replay-badge')).toBeHidden();
    const watched = await page.evaluate(() => window.__kev!.status());
    expect(watched.time).toBeCloseTo(played.time, 6);
    expect(watched.loot).toBe(played.loot);
    // Un rejeu regardé ne modifie pas la sauvegarde.
    expect(await page.evaluate(() => JSON.stringify(window.__kev!.save()))).toBe(saveBefore);
    expect(errors).toEqual([]);
  });

  test('un fichier qui n’est pas un rejeu est refusé avec un message, sans planter', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await page.getByTestId('levels').click();
    await page.getByTestId('replay-file').setInputFiles({
      name: 'faux.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"v":1,"level":"galerie"'),
    });
    await expect(page.getByTestId('notice')).toContainText('pas un rejeu');
    expect(await state(page)).toBe('levels');
    // Casse inconnu.
    const unknown = { v: 1, level: 'nulle-part', seed: 1, dt: 1 / 60, runs: [{ n: 5, input: idle() }] };
    await page.getByTestId('replay-file').setInputFiles({
      name: 'inconnu.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(unknown)),
    });
    await expect(page.getByTestId('notice')).toContainText('casse inconnu');
    // Le message disparaît en revenant sur la carte.
    await page.getByRole('button', { name: '‹ Retour' }).click();
    await page.getByTestId('levels').click();
    await expect(page.getByTestId('notice')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('un rejeu tronqué s’arrête proprement et le dit', async ({ page }) => {
    await page.goto('/');
    const level = await page.evaluate(() => window.__kev!.levelId(0));
    const short = { v: 1, level, seed: 3, dt: 1 / 60, runs: [{ n: 30, input: idle() }] };
    await page.getByTestId('levels').click();
    await page.getByTestId('replay-file').setInputFiles({
      name: 'court.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(short)),
    });
    await expect(page.getByTestId('notice')).toContainText('s’arrête avant la fin', { timeout: 10_000 });
    expect(await state(page)).toBe('levels');
  });

  test('une partie interrompue par la pause et les options reste enregistrée en entier', async ({ page }) => {
    await page.goto('/');
    // Partie interrompue par la pause et les options, puis menée à terme par le bot : tout est enregistré.
    await page.evaluate(() => {
      window.__kev!.start(0, 1);
      window.__kev!.bot(true, 1);
    });
    await page.getByTestId('pause').click();
    await page.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('button', { name: 'Retour', exact: true }).click();
    expect(await state(page)).toBe('paused');
    await page.getByTestId('resume').click();
    await page.evaluate(() => window.__kev!.speed(16));
    await page.waitForFunction(() => ['result', 'caught'].includes(window.__kev!.state()), undefined, {
      timeout: 120_000,
      polling: 200,
    });
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-replay').click()]);
    const text = await readFile((await download.path())!, 'utf8');
    const json = JSON.parse(text) as { runs: Array<{ n: number }>; outcome: string };
    expect(['escaped', 'caught']).toContain(json.outcome);
    // Chaque pas simulé a son entrée enregistrée, ni plus ni moins (la pause ne compte pas).
    const time = await page.evaluate(() => window.__kev!.status().time);
    expect(json.runs.reduce((s, r) => s + r.n, 0)).toBe(Math.round(time * 60));
  });
});

function idle(): object {
  return { move: { x: 0, y: 0 }, run: false, sneak: false, interact: false, throwAt: null, smoke: false };
}

test('mobile : pendant un rejeu, le badge ne chevauche pas le HUD et les commandes tactiles sont cachées', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'profil mobile uniquement');
  await page.goto('/');
  const level = await page.evaluate(() => window.__kev!.levelId(0));
  const input = { move: { x: 0, y: 1 }, run: false, sneak: false, interact: false, throwAt: null, smoke: false };
  await page.getByTestId('levels').tap();
  await page.getByTestId('replay-file').setInputFiles({
    name: 'r.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ v: 1, level, seed: 1, dt: 1 / 60, runs: [{ n: 6000, input }] })),
  });
  await expect(page.locator('.replay-badge')).toBeVisible();
  await expect(page.getByTestId('btn-action')).toBeHidden();
  const badge = (await page.locator('.replay-badge').boundingBox())!;
  for (const sel of ['.hud-tl', '.hud-tr', '.hud-vis']) {
    const box = (await page.locator(sel).first().boundingBox())!;
    const overlap =
      badge.x < box.x + box.width &&
      box.x < badge.x + badge.width &&
      badge.y < box.y + box.height &&
      box.y < badge.y + badge.height;
    expect(overlap, `badge sur ${sel}`).toBe(false);
  }
});
