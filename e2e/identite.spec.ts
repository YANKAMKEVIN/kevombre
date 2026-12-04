import { expect, test, type Page } from '@playwright/test';

import type {} from '../src/debug';

/**
 * Identité « plan de cambriolage sur calque » : lettrage embarqué, feuilles de calque, cases à angles
 * droits, faisceau de la torche au focus, ronde de la torche au repos (arrêtée en mouvement réduit),
 * et rien qui déborde de l'écran, debout comme couché.
 */
async function open(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page).toHaveTitle('Pénombre');
  await expect(page.locator('.logo')).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

const css = (page: Page, sel: string, prop: string): Promise<string> =>
  page
    .locator(sel)
    .first()
    .evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), prop);

/** Éléments de l'écran ouvert qui dépassent de la fenêtre sur les côtés (le ruban adhésif, décoratif, n'est pas un élément). */
const debordements = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.ui .screen *:not(.plan):not(.plan *):not(.torche)')]
      .filter((e) => e.getClientRects().length > 0)
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.left < -1 || r.right > innerWidth + 1;
      })
      .map((e) => `${e.className || e.tagName} ${(e.textContent ?? '').trim().slice(0, 20)}`),
  );

test('lettrage Major Mono Display embarqué, palette de la planche, feuilles de calque', async ({ page }) => {
  const reseau: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost')) reseau.push(r.url());
  });
  await open(page);
  expect(await css(page, '.logo', 'font-family')).toContain('Major Mono Display');
  expect(await page.evaluate(() => document.fonts.check('40px "Major Mono Display"', 'pénOMBRE'))).toBe(true);
  // Police à chasse fixe : « pén » et « OMBRE » ont la même largeur par lettre (le « é » vient bien de la police).
  const [pen, ombre] = await page.locator('.logo span').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  expect(pen! / 3).toBeCloseTo(ombre! / 5, 0);
  await expect(page.locator('.logo')).toHaveAttribute('aria-label', 'Pénombre');
  // Bleu nuit du plan derrière, calque pour les feuilles, encre pour le texte.
  expect(await css(page, 'body', 'background-color')).toBe('rgb(15, 27, 51)');
  for (const feuille of ['.logo-wrap', '.title-screen .menu']) {
    expect(await css(page, feuille, 'background-color'), feuille).toBe('rgb(237, 237, 230)');
  }
  expect(await css(page, '[data-testid=play]', 'color')).toBe('rgb(15, 27, 51)');
  // Le bouton est une case de cartouche : angles droits, repère numéroté, surlignage jaune torche.
  expect(await css(page, '[data-testid=play]', 'border-top-left-radius')).toBe('0px');
  const repere = await page.getByTestId('play').evaluate((e) => getComputedStyle(e, '::before').content);
  expect(repere).toContain('counter(repere');
  const surlignage = await page.getByTestId('play').evaluate((e) => getComputedStyle(e, '::after').backgroundColor);
  expect(surlignage).toBe('rgb(242, 209, 75)');
  await expect(page.getByTestId('play')).toContainText('Passer à l’acte');
  expect(reseau, 'aucune ressource hors du jeu').toEqual([]);
});

test('le focus est le faisceau de la torche : halo jaune et trait net', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'clavier : profil bureau');
  await open(page);
  // Le bouton principal a le focus à l'ouverture ; Tab passe au suivant.
  await page.keyboard.press('Tab');
  const b = page.getByTestId('levels');
  await expect(b).toBeFocused();
  // Le halo s'installe en 0,2 s (transition).
  await expect.poll(() => b.evaluate((e) => getComputedStyle(e).boxShadow)).toContain('rgba(242, 209, 75, 0.5)');
  expect(await b.evaluate((e) => `${getComputedStyle(e).outlineStyle} ${getComputedStyle(e).outlineWidth}`)).toBe('solid 2px');
  expect(await page.getByTestId('play').evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('none');
});

test('au repos, la torche parcourt le trajet (transform seul)', async ({ page }) => {
  await open(page);
  const torche = page.locator('.torche');
  await expect(torche).toHaveCount(1);
  const anim = await torche.evaluate((e) => {
    const a = e.getAnimations()[0];
    const k = (a?.effect as KeyframeEffect | undefined)?.getKeyframes() ?? [];
    return {
      etat: a?.playState,
      proprietes: [...new Set(k.flatMap((f) => Object.keys(f)))].filter(
        (p) => !['offset', 'easing', 'composite', 'computedOffset'].includes(p),
      ),
      evenements: getComputedStyle(e).pointerEvents,
    };
  });
  expect(anim.etat).toBe('running');
  expect(anim.proprietes).toEqual(['transform']);
  expect(anim.evenements).toBe('none');
  // Elle bouge vraiment.
  const x0 = (await torche.boundingBox())!;
  await page.waitForTimeout(1200);
  const x1 = (await torche.boundingBox())!;
  expect(Math.hypot(x1.x - x0.x, x1.y - x0.y)).toBeGreaterThan(1);
});

test.describe('mouvement réduit', () => {
  test.use({ reducedMotion: 'reduce' });

  test('la torche reste posée sur le plan', async ({ page }) => {
    await open(page);
    expect(await page.locator('.torche').evaluate((e) => e.getAnimations().length)).toBe(0);
  });
});

test('réglage « Animations réduites » : la torche s’arrête aussi', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__kev!.show('options'));
  await page.locator('[data-setting=reducedMotion]').check();
  await page.evaluate(() => window.__kev!.show('title'));
  expect(await page.locator('.torche').evaluate((e) => e.getAnimations().length)).toBe(0);
});

test('HUD : cotes et cases à angles droits, plus de pastilles', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__kev!.start(0, 1));
  await expect(page.getByTestId('pause')).toBeVisible();
  for (const sel of ['.hud-loot', '.hud-time', '.hud-pause', '.hud-vis', '.hud-toast']) {
    expect(await css(page, sel, 'border-top-left-radius'), sel).toBe('0px');
  }
  expect(await css(page, '.hud-level', 'font-family')).toContain('Major Mono Display');
  const pause = (await page.getByTestId('pause').boundingBox())!;
  expect(Math.min(pause.width, pause.height)).toBeGreaterThanOrEqual(44);
});

for (const vue of [
  { nom: 'petit téléphone debout', viewport: { width: 320, height: 568 } },
  { nom: 'téléphone debout', viewport: { width: 390, height: 844 } },
  { nom: 'téléphone couché', viewport: { width: 844, height: 390 } },
  { nom: 'ordinateur', viewport: { width: 1280, height: 720 } },
]) {
  test(`${vue.nom} : aucune feuille ne déborde, le titre et le menu ne se chevauchent pas`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'mesuré une fois, sur le projet mobile');
    await page.setViewportSize(vue.viewport);
    await open(page);
    const boite = async (sel: string) => (await page.locator(sel).boundingBox())!;
    const [titre, menu, logo] = [await boite('.logo-wrap'), await boite('.title-screen .menu'), await boite('.logo')];
    const separes = titre.y + titre.height <= menu.y + 1 || titre.x + titre.width <= menu.x + 1;
    expect(separes, 'la feuille du titre ne passe pas sous le menu').toBe(true);
    // Le nom du jeu tient en entier dans sa feuille.
    expect(await page.locator('.logo').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    expect(logo.x).toBeGreaterThanOrEqual(0);
    expect(logo.x + logo.width).toBeLessThanOrEqual(vue.viewport.width);
    for (const s of ['title', 'levels', 'brief', 'options', 'caught', 'finale'] as const) {
      await page.evaluate((st) => window.__kev!.show(st), s);
      await expect(page.locator('.ui .screen')).toBeVisible();
      expect(await debordements(page), s).toEqual([]);
      // Aucun défilement horizontal.
      expect(await page.locator('.ui .screen').evaluate((e) => ((e.scrollLeft = 1e4), e.scrollLeft)), s).toBe(0);
    }
  });
}
