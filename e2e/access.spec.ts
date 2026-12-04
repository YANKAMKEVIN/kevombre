import { expect, test, type Page } from '@playwright/test';

import type {} from '../src/debug';

/**
 * Accessibilité : tout le jeu au clavier, cibles au doigt, téléphone couché,
 * et pas de caillou gaspillé par un simple toucher.
 */
const state = (page: Page): Promise<string> => page.evaluate(() => window.__kev!.state());
const focused = (page: Page): Promise<string> =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.testid ?? document.activeElement?.tagName ?? '');

/** Attend la fin du fondu d'entrée de l'écran (il décale le panneau de quelques pixels). */
async function settle(page: Page): Promise<void> {
  await page.locator('.ui .screen').evaluate((e) =>
    Promise.all(
      e
        .getAnimations({ subtree: true })
        // Les animations sans fin (halo du titre) ne « finissent » jamais : seul le fondu compte.
        .filter((a) => Number.isFinite(a.effect?.getComputedTiming().iterations ?? Infinity))
        .map((a) => a.finished),
    ).then(() => undefined),
  );
}

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page).toHaveTitle('Pénombre');
  await expect(page.locator('.logo')).toBeVisible();
}

test.describe('clavier', () => {
  test.skip(({ isMobile }) => isMobile, 'clavier : profil bureau');

  test('du titre à la partie avec Entrée seule, chaque écran s’ouvre sur son bouton principal', async ({ page }) => {
    await open(page);
    expect(await focused(page)).toBe('play');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-screen=brief]')).toBeVisible();
    expect(await focused(page)).toBe('start');
    await page.keyboard.press('Enter');
    expect(await state(page)).toBe('playing');
    // En partie, plus aucun bouton ne garde le focus (Espace = action, jamais un clic).
    expect(await focused(page)).toBe('BODY');
  });

  test('Échap revient en arrière : briefing → carte → titre, la carte s’ouvre sur le dernier casse débloqué', async ({
    page,
  }) => {
    await open(page);
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('levels');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-screen=levels]')).toBeVisible();
    expect(await focused(page)).toBe('level-0');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-screen=brief]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-screen=levels]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-screen=title]')).toBeVisible();
    expect(await focused(page)).toBe('play');
    // Sur le titre, Échap ne fait rien.
    await page.keyboard.press('Escape');
    expect(await state(page)).toBe('title');
  });

  test('Options ouvertes depuis la pause : Échap revient à la pause, la partie reste figée', async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__kev!.start(0, 1));
    await page.keyboard.press('Escape');
    expect(await state(page)).toBe('paused');
    expect(await focused(page)).toBe('resume');
    const before = await page.evaluate(() => window.__kev!.status().time);
    await page.locator('[data-action=options]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-screen=options]')).toBeVisible();
    await page.keyboard.press('Escape');
    expect(await state(page)).toBe('paused');
    expect(await page.evaluate(() => window.__kev!.status().time)).toBe(before);
    await page.keyboard.press('Escape');
    expect(await state(page)).toBe('playing');
  });

  test('Espace maintenu au moment d’être attrapé : le relâcher ne clique pas « Réessayer »', async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__kev!.start(0, 1));
    await page.keyboard.down('Space');
    await page.evaluate(() => window.__kev!.show('caught'));
    expect(await focused(page)).toBe('retry');
    await page.keyboard.up('Space');
    await page.waitForTimeout(150);
    expect(await state(page)).toBe('caught');
    // Entrée, elle, réessaie (bouton principal).
    await page.keyboard.press('Enter');
    expect(await state(page)).toBe('playing');
  });

  test('Tab en partie ne fait rien : pas de pause, le clavier reste au jeu', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      (window as unknown as { blurs: number }).blurs = 0;
      addEventListener('blur', () => (window as unknown as { blurs: number }).blurs++);
    });
    // Comme un joueur : Entrée sur « Passer à l’acte » puis « Entrer » (le bouton disparaît, le focus avec).
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    expect(await state(page)).toBe('playing');
    // Avant : le focus sortait de la page (barre d'adresse), la fenêtre perdait le focus et la partie se mettait en pause.
    for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    expect(await state(page)).toBe('playing');
    expect(await focused(page)).toBe('BODY');
    expect(await page.evaluate(() => (window as unknown as { blurs: number }).blurs)).toBe(0);
    // Le jeu entend toujours le clavier.
    const x0 = (await page.evaluate(() => window.__kev!.player())).x;
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(400);
    await page.keyboard.up('KeyD');
    expect((await page.evaluate(() => window.__kev!.player())).x).toBeGreaterThan(x0);
  });

  test('Tab tourne en boucle dans chaque écran sans jamais sortir de la page', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      (window as unknown as { blurs: number }).blurs = 0;
      addEventListener('blur', () => (window as unknown as { blurs: number }).blurs++);
    });
    const cycle = async (keys: string, n: number): Promise<string[]> => {
      const seen: string[] = [];
      for (let i = 0; i < n; i++) {
        await page.keyboard.press(keys);
        seen.push(await focused(page));
      }
      return seen;
    };
    expect(await cycle('Tab', 4)).toEqual(['levels', 'BUTTON', 'play', 'levels']);
    expect(await cycle('Shift+Tab', 3)).toEqual(['play', 'BUTTON', 'levels']);
    await page.evaluate(() => window.__kev!.start(0, 1));
    await page.keyboard.press('Escape');
    const pause = await cycle('Tab', 5);
    expect(pause[3]).toBe('resume');
    expect(pause[4]).toBe(pause[0]);
    expect(await state(page)).toBe('paused');
    expect(await page.evaluate(() => (window as unknown as { blurs: number }).blurs)).toBe(0);
  });

  test('focus visible sur les cartes et les réglages', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-screen=levels]')).toBeVisible();
    const outline = (sel: string): Promise<string> =>
      page.locator(sel).evaluate((e) => {
        const s = getComputedStyle(e);
        return `${s.outlineStyle} ${s.outlineWidth}`;
      });
    expect(await outline('[data-testid=level-0]')).toBe('solid 2px');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-screen=options]')).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => (document.activeElement as HTMLInputElement).dataset.setting)).toBe('music');
    expect(await outline('[data-setting=music]')).toBe('solid 2px');
  });
});

test.describe('au doigt', () => {
  test.skip(({ isMobile }) => !isMobile, 'profil mobile uniquement');

  test('un toucher sur le décor ne lance pas de caillou ; bouton ● puis toucher la cible, si', async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.__kev!.start(0, 1));
    await expect(page.getByTestId('btn-pebble')).toBeVisible();
    const vp = page.viewportSize()!;
    const pebbles = (): Promise<number> => page.evaluate(() => window.__kev!.gadgets().pebbles);
    expect(await pebbles()).toBe(2);
    // Moitié droite (hors joystick et boutons) : avant la correction, chaque toucher lançait un caillou.
    for (let i = 0; i < 3; i++) await page.touchscreen.tap(vp.width * 0.75, vp.height * (0.3 + i * 0.05));
    await page.waitForTimeout(250);
    expect(await pebbles()).toBe(2);
    await page.getByTestId('btn-pebble').tap();
    await expect(page.locator('.hud-aim')).toHaveClass(/on/);
    await page.touchscreen.tap(vp.width * 0.75, vp.height * 0.4);
    await expect.poll(pebbles).toBe(1);
    await expect(page.locator('.hud-aim')).not.toHaveClass(/on/);
  });

  test('toutes les cibles font au moins 44 px, sur chaque écran', async ({ page }) => {
    await open(page);
    const small = (): Promise<string[]> =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.ui button, .ui label, .hud button, .touch button')]
          .filter((e) => e.offsetParent !== null)
          .map((e) => ({ e, r: e.getBoundingClientRect() }))
          .filter(({ r }) => r.width < 44 || r.height < 44)
          .map(({ e, r }) => `${(e.textContent ?? '').trim().slice(0, 24)} ${Math.round(r.width)}×${Math.round(r.height)}`),
      );
    for (const s of ['title', 'levels', 'brief', 'options', 'caught'] as const) {
      await page.evaluate((st) => window.__kev!.show(st), s);
      expect(await small(), s).toEqual([]);
    }
    await page.evaluate(() => window.__kev!.start(0, 1));
    await expect(page.getByTestId('pause')).toBeVisible();
    expect(await small(), 'partie').toEqual([]);
    await page.getByTestId('pause').tap();
    expect(await small(), 'pause').toEqual([]);
  });
});

test('titre et épilogue ne glissent pas : le lent zoom du décor ne crée pas de défilement', async ({ page }) => {
  await open(page);
  const overflow = (): Promise<number> =>
    page.locator('.ui .screen').evaluate((e) => {
      e.scrollTop = 1e4;
      return e.scrollTop;
    });
  // Avant : 7 px au bout d'une seconde, plus de 15 px après vingt secondes (la page glissait sous le doigt).
  await page.waitForTimeout(1500);
  expect(await overflow(), 'titre').toBe(0);
  await page.evaluate(() => window.__kev!.show('finale'));
  await page.waitForTimeout(1500);
  expect(await overflow(), 'épilogue').toBe(0);
});

test.describe('petit téléphone (320×568)', () => {
  test.skip(({ isMobile }) => !isMobile, 'profil mobile uniquement');

  test('briefing : « Entrer » reste à l’écran et se touche, le texte défile derrière', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await open(page);
    await page.getByTestId('play').tap();
    await expect(page.locator('[data-screen=brief]')).toBeVisible();
    await settle(page);
    const scr = page.locator('.ui .screen');
    // Le briefing est plus haut que l'écran…
    expect(await scr.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeGreaterThan(40);
    // … mais les deux boutons sont visibles sans défiler (avant : sous le pli).
    for (const sel of ['[data-action=levels]', '[data-testid=start]']) {
      const r = (await page.locator(`.brief-screen ${sel}`).boundingBox())!;
      expect(r.y + r.height, sel).toBeLessThanOrEqual(568);
    }
    // Le texte défile toujours jusqu'au bout (équipement visible en bas).
    await scr.evaluate((e) => (e.scrollTop = 1e4));
    const kit = (await page.locator('.kit').boundingBox())!;
    const row = (await page.locator('.brief-screen .row').boundingBox())!;
    expect(kit.y + kit.height).toBeLessThanOrEqual(row.y + 1);
    await page.getByTestId('start').tap();
    expect(await state(page)).toBe('playing');
  });
});

test.describe('téléphone couché', () => {
  test.skip(({ isMobile }) => !isMobile, 'profil mobile uniquement');

  for (const size of [
    { width: 915, height: 412 },
    { width: 667, height: 360 },
    { width: 568, height: 320 },
  ]) {
    test(`${size.width}×${size.height} : les boutons de chaque écran tiennent sans défiler`, async ({ page }) => {
      await page.setViewportSize(size);
      await open(page);
      const outside = (): Promise<string[]> =>
        page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('.ui button')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth;
            })
            .map((e) => (e.textContent ?? '').trim()),
        );
      for (const s of ['title', 'brief', 'options', 'paused', 'caught'] as const) {
        if (s === 'paused') await page.evaluate(() => window.__kev!.start(0, 1));
        await page.evaluate((st) => window.__kev!.show(st), s);
        await expect(page.locator('.ui .screen')).toBeVisible();
        await settle(page);
        expect(await outside(), s).toEqual([]);
      }
      // Résultat réel (bot, graine fixe) : Rejouer, Casse suivant et l'export restent visibles.
      await page.evaluate(() => {
        window.__kev!.start(0, 1);
        window.__kev!.bot(true, 16);
      });
      await page.waitForFunction(() => window.__kev!.state() === 'result', undefined, { timeout: 120_000, polling: 200 });
      await page.evaluate(() => window.__kev!.bot(false, 1));
      await expect(page.getByTestId('next')).toBeVisible();
      await settle(page);
      expect(await outside(), 'result').toEqual([]);
      // Carte : les cartes se lisent en trois colonnes.
      await page.evaluate(() => window.__kev!.show('levels'));
      await settle(page);
      const tops = await page.locator('.card').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      expect(new Set(tops).size).toBe(2);
    });
  }
});
