import { expect, test, type CDPSession, type Page } from '@playwright/test';

import type {} from '../src/debug';

/**
 * Grille « top 10 mobile », mesurée sur un téléphone debout (Pixel 7) : un seul gros bouton sous le
 * pouce, deux touchers au plus avant de jouer, premier geste guidé par une main fantôme et fait en
 * moins de 10 s, main qui disparaît pour de bon, textes lisibles (alpha composé), cibles de 44 px,
 * fin de casse qui dit pourquoi (échec) ou déroule sa file (victoire).
 */
const state = (page: Page): Promise<string> => page.evaluate(() => window.__kev!.state());

/** Attend la fin des animations d'entrée (fondu, file de la victoire) : la CI est plus lente qu'un poste. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        // Les animations sans fin (décor, main fantôme) ne « finissent » jamais.
        .filter((a) => Number.isFinite(a.effect?.getComputedTiming().iterations ?? Infinity))
        .map((a) => a.finished.catch(() => undefined)),
    ).then(() => undefined),
  );
}

/** Textes visibles dont le contraste est sous 4,5:1 (couleur et fonds translucides composés, pire teinte des dégradés). */
function lowContrast(page: Page, root: string): Promise<string[]> {
  return page.evaluate((sel) => {
    type C = number[];
    const parse = (s: string): C => (s.match(/[\d.]+/g) ?? []).map(Number);
    const lin = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    const lum = (c: C): number => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
    const over = (top: C, bot: C): C => [0, 1, 2].map((i) => top[i]! * (top[3] ?? 1) + bot[i]! * (1 - (top[3] ?? 1)));
    const background = (el: Element): C => {
      const layers: C[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e);
        const cols = cs.backgroundImage.includes('gradient')
          ? (cs.backgroundImage.match(/rgba?\([^)]+\)/g) ?? []).map(parse)
          : [];
        // Dégradé : on garde la teinte la plus claire (pire cas pour un texte clair, et le bouton laiton
        // est vérifié avec son bas, plus sombre, par le test de palette).
        if (cols.length) layers.push(cols.reduce((a, b) => (lum(b) > lum(a) ? b : a)));
        const bg = parse(cs.backgroundColor);
        if (bg.length && (bg[3] ?? 1) > 0) layers.push(bg);
        if (bg.length && (bg[3] ?? 1) >= 1) break;
      }
      return layers.reduceRight<C>((acc, l) => over(l, acc), [7, 9, 20]);
    };
    const low: string[] = [];
    for (const el of document.querySelectorAll(`${sel} *`)) {
      const text = [...el.childNodes]
        .filter((n) => n.nodeType === 3 && n.textContent!.trim())
        .map((n) => n.textContent!.trim())
        .join(' ');
      if (!text || !el.getClientRects().length) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.color === 'rgba(0, 0, 0, 0)') continue;
      let alpha = 1;
      for (let e: Element | null = el; e; e = e.parentElement) alpha *= Number(getComputedStyle(e).opacity);
      if (alpha === 0) continue;
      const bg = background(el);
      const c = parse(cs.color);
      const fg = over([c[0]!, c[1]!, c[2]!, (c[3] ?? 1) * alpha], bg);
      const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a) as [number, number];
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < 4.5) low.push(`« ${text.slice(0, 30)} » ${ratio.toFixed(2)}:1`);
    }
    return low;
  }, root);
}

/** Commandes visibles de moins de 44 × 44 px. */
function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.ui button, .ui label, .hud button, .touch button')]
      .filter((e) => e.offsetParent !== null)
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width < 44 || r.height < 44)
      .map(({ e, r }) => `${(e.textContent ?? '').trim().slice(0, 24)} ${Math.round(r.width)}×${Math.round(r.height)}`),
  );
}

async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
}

test.describe('grille au doigt (téléphone debout)', () => {
  test.skip(({ isMobile }) => !isMobile, 'profil mobile uniquement');

  test('accueil sous le pouce, deux touchers, premier geste guidé en moins de 10 s, main disparue pour de bon', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const t0 = Date.now();
    await page.goto('/');
    await expect(page).toHaveTitle('Pénombre');
    await expect(page.locator('.logo')).toBeVisible();
    await settle(page);
    const h = page.viewportSize()!.height;

    // Accueil : un seul gros bouton d'action, au moins 240 × 52, centré entre 72 et 79 % de la hauteur.
    const play = (await page.getByTestId('play').boundingBox())!;
    const centre = (play.y + play.height / 2) / h;
    expect(play.width, 'largeur du bouton principal').toBeGreaterThanOrEqual(240);
    expect(play.height, 'hauteur du bouton principal').toBeGreaterThanOrEqual(52);
    expect(centre, 'centre du bouton principal (part de la hauteur)').toBeGreaterThanOrEqual(0.72);
    expect(centre).toBeLessThanOrEqual(0.79);
    await expect(page.locator('.title-screen .btn.primary')).toHaveCount(1);
    await expect(page.getByTestId('play')).toContainText('Casse I');
    expect(await lowContrast(page, '.ui'), 'contrastes de l’accueil').toEqual([]);
    expect(await smallTargets(page), 'cibles de l’accueil').toEqual([]);

    // Avant de jouer : deux touchers au plus (Passer à l’acte, puis Entrer sur le briefing).
    let taps = 0;
    await page.getByTestId('play').tap();
    taps++;
    await expect(page.locator('[data-screen=brief]')).toBeVisible();
    await settle(page);
    expect(await lowContrast(page, '.ui'), 'contrastes du briefing').toEqual([]);
    await page.getByTestId('start').tap();
    taps++;
    await expect.poll(() => state(page)).toBe('playing');
    expect(taps).toBeLessThanOrEqual(2);

    // Main fantôme sur la zone du joystick, cible éclairée, reste assombri ; elle ne prend aucun toucher.
    const coach = page.getByTestId('coach');
    const hand = page.getByTestId('coach-hand');
    await expect(coach).toBeVisible();
    await expect(hand).toBeVisible();
    await expect(coach).toHaveAttribute('data-step', 'stick');
    await settle(page);
    expect(await coach.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
    const hb = (await hand.boundingBox())!;
    const finger = { x: hb.x + hb.width * 0.4, y: hb.y + hb.height * 0.3 };
    // Sous le doigt posé sur la main : la zone du joystick, pas la main.
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className, finger)).toBe('stick-zone');
    expect(await lowContrast(page, '.coach'), 'contrastes de la consigne').toEqual([]);
    expect(await smallTargets(page), 'cibles en partie').toEqual([]);

    // Premier geste là où la main le montre : l'Ombre avance, la main s'efface, en moins de 10 s.
    const p0 = await page.evaluate(() => window.__kev!.player());
    const cdp = await page.context().newCDPSession(page);
    await touch(cdp, 'touchStart', finger.x, finger.y);
    for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', finger.x + i * 4, finger.y + i * 12);
    await expect(coach).toBeHidden({ timeout: 4000 });
    const elapsed = Date.now() - t0;
    await touch(cdp, 'touchEnd');
    const p1 = await page.evaluate(() => window.__kev!.player());
    expect(Math.hypot(p1.x - p0.x, p1.y - p0.y), 'l’Ombre a bougé').toBeGreaterThan(0.4);
    expect(elapsed, `premier geste en ${(elapsed / 1000).toFixed(1)} s`).toBeLessThan(10_000);
    expect(await page.evaluate(() => (window.__kev!.save() as { tutorialDone: boolean }).tutorialDone)).toBe(true);

    // Au retour, plus de main : le joueur sait se déplacer.
    await page.reload();
    await page.getByTestId('play').tap();
    await page.getByTestId('start').tap();
    await expect.poll(() => state(page)).toBe('playing');
    await page.waitForTimeout(300);
    await expect(coach).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('échec court qui dit pourquoi, relance en un toucher ; victoire en file, prochaine récompense en dernier', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('.logo')).toBeVisible();
    await page.evaluate(() => window.__kev!.start(0, 1));
    await page.evaluate(() => window.__kev!.show('caught'));
    await settle(page);
    await expect(page.getByTestId('caught-why')).toBeVisible();
    await expect(page.getByTestId('caught-rule')).toBeVisible();
    await expect(page.locator('.caught-screen .btn.primary')).toHaveCount(1);
    expect(await lowContrast(page, '.ui'), 'contrastes de l’échec').toEqual([]);
    expect(await smallTargets(page), 'cibles de l’échec').toEqual([]);
    await page.getByTestId('retry').tap();
    expect(await state(page)).toBe('playing');

    // Victoire (bot, graine fixe) : titre, phrase de performance, récompense en dernier (file de 300 ms).
    await page.evaluate(() => window.__kev!.bot(true, 16));
    await page.waitForFunction(() => window.__kev!.state() === 'result', undefined, { timeout: 120_000, polling: 200 });
    await page.evaluate(() => window.__kev!.bot(false, 1));
    await expect(page.getByTestId('next')).toBeVisible();
    const delays = await page
      .locator('.result-screen [data-seq]')
      .evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).animationDelay)));
    expect(delays).toEqual([0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1]);
    const last = await page.locator('.result-screen [data-seq]').last().getAttribute('data-testid');
    expect(last).toBe('reward');
    await settle(page);
    await expect(page.getByTestId('performance')).not.toBeEmpty();
    await expect(page.getByTestId('reward')).not.toBeEmpty();
    expect(await lowContrast(page, '.ui'), 'contrastes de la victoire').toEqual([]);
    expect(await smallTargets(page), 'cibles de la victoire').toEqual([]);
  });

  test.describe('mouvement réduit', () => {
    test.use({ reducedMotion: 'reduce' });

    test('la file de la victoire arrive sans délai', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('.logo')).toBeVisible();
      await page.evaluate(() => {
        window.__kev!.start(0, 1);
        window.__kev!.bot(true, 16);
      });
      await page.waitForFunction(() => window.__kev!.state() === 'result', undefined, { timeout: 120_000, polling: 200 });
      const delays = await page
        .locator('.result-screen [data-seq]')
        .evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).animationDelay)));
      expect(delays.every((d) => d === 0)).toBe(true);
    });
  });
});

test('au clavier, le premier casse montre les touches jusqu’au premier pas', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'profil bureau');
  await page.goto('/');
  await expect(page.locator('.logo')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-screen=brief]')).toBeVisible();
  await page.keyboard.press('Enter');
  const coach = page.getByTestId('coach');
  await expect(coach).toBeVisible();
  await expect(coach).toHaveAttribute('data-step', 'keys');
  await expect(page.getByTestId('coach-hand')).toBeHidden();
  await page.keyboard.down('KeyS');
  await expect(coach).toBeHidden({ timeout: 4000 });
  await page.keyboard.up('KeyS');
  // Les parties suivantes, au même casse, n'ont plus de guidage.
  await page.evaluate(() => window.__kev!.start(0, 2));
  await page.waitForTimeout(200);
  await expect(coach).toBeHidden();
});
