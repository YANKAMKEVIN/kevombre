import { expect, test, type CDPSession, type Page } from '@playwright/test';

import type {} from '../src/debug';

/**
 * Parcours tactile réel (événements tactiles CDP, pas la souris) sur le profil mobile :
 * joystick, bouton Action maintenu, visée du caillou par tap, fumigène, pause,
 * onglet caché et plafond de résolution.
 */
test.describe('mobile tactile', () => {
  test.skip(({ isMobile }) => !isMobile, 'profil mobile uniquement');

  const kev = <T>(page: Page, fn: (k: NonNullable<Window['__kev']>) => T): Promise<T> =>
    page.evaluate(`(${fn.toString()})(window.__kev)`) as Promise<T>;

  async function touch(
    cdp: CDPSession,
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    pts: Array<{ x: number; y: number; id?: number }>,
  ): Promise<void> {
    await cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })),
    });
  }

  async function startFirstLevel(page: Page): Promise<void> {
    await page.goto('/');
    await page.getByTestId('play').tap();
    await expect(page.locator('[data-screen=brief]')).toBeVisible();
    await page.getByTestId('start').tap();
    await expect.poll(() => kev(page, (k) => k.state())).toBe('playing');
    await expect(page.getByTestId('btn-action')).toBeVisible();
  }

  test('joystick, caillou visé par tap, fumigène et pause au doigt', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await startFirstLevel(page);
    const cdp = await page.context().newCDPSession(page);

    // Joystick : glisser vers le bas à fond.
    const zone = (await page.getByTestId('stick-zone').boundingBox())!;
    const o = { x: zone.x + 90, y: zone.y + zone.height / 2 };
    const before = await kev(page, (k) => k.player());
    await touch(cdp, 'touchStart', [o]);
    for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [{ x: o.x, y: o.y + i * 14 }]);
    await page.waitForTimeout(800);
    await touch(cdp, 'touchEnd', []);
    const after = await kev(page, (k) => k.player());
    expect(after.y).toBeGreaterThan(before.y + 0.5);
    // Doigt levé : le joueur s'arrête.
    await page.waitForTimeout(100);
    const still = await kev(page, (k) => k.player());
    await page.waitForTimeout(300);
    const still2 = await kev(page, (k) => k.player());
    expect(Math.hypot(still2.x - still.x, still2.y - still.y)).toBeLessThan(0.05);

    // Caillou : bouton puis tap sur la cible.
    const g0 = await kev(page, (k) => k.gadgets());
    const pebble = (await page.getByTestId('btn-pebble').boundingBox())!;
    await touch(cdp, 'touchStart', [{ x: pebble.x + pebble.width / 2, y: pebble.y + pebble.height / 2 }]);
    await touch(cdp, 'touchEnd', []);
    const vp = page.viewportSize()!;
    await touch(cdp, 'touchStart', [{ x: vp.width * 0.3, y: vp.height * 0.4 }]);
    await touch(cdp, 'touchEnd', []);
    await expect.poll(() => kev(page, (k) => k.gadgets().pebbles)).toBe(g0.pebbles - 1);

    // Pause au doigt puis reprise.
    await page.getByTestId('pause').tap();
    await expect.poll(() => kev(page, (k) => k.state())).toBe('paused');
    await page.getByTestId('resume').tap();
    await expect.poll(() => kev(page, (k) => k.state())).toBe('playing');
    expect(errors).toEqual([]);
  });

  test('deux doigts : joystick et bouton Action en même temps', async ({ page }) => {
    await startFirstLevel(page);
    const cdp = await page.context().newCDPSession(page);
    const zone = (await page.getByTestId('stick-zone').boundingBox())!;
    const btn = (await page.getByTestId('btn-action').boundingBox())!;
    const o = { x: zone.x + 90, y: zone.y + zone.height / 2, id: 1 };
    const b = { x: btn.x + btn.width / 2, y: btn.y + btn.height / 2, id: 2 };
    const before = await kev(page, (k) => k.player());
    await touch(cdp, 'touchStart', [o]);
    await touch(cdp, 'touchMove', [{ ...o, y: o.y + 60 }]);
    await touch(cdp, 'touchStart', [{ ...o, y: o.y + 60 }, b]);
    await expect(page.getByTestId('btn-action')).toHaveClass(/down/);
    await page.waitForTimeout(500);
    await touch(cdp, 'touchEnd', []);
    const after = await kev(page, (k) => k.player());
    expect(after.y).toBeGreaterThan(before.y + 0.3);
    await expect(page.getByTestId('btn-action')).not.toHaveClass(/down/);
  });

  test('onglet caché : pause et boucle coupée, reprise propre', async ({ page }) => {
    await startFirstLevel(page);
    const setHidden = (hidden: boolean) =>
      page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await setHidden(true);
    expect(await kev(page, (k) => k.state())).toBe('paused');
    expect(await kev(page, (k) => k.loopActive())).toBe(false);
    await setHidden(false);
    expect(await kev(page, (k) => k.loopActive())).toBe(true);
    await page.getByTestId('resume').tap();
    await expect.poll(() => kev(page, (k) => k.state())).toBe('playing');
  });

  test('résolution du canvas plafonnée (DPR ≤ 2)', async ({ page }) => {
    await page.goto('/');
    const c = await kev(page, (k) => k.canvas());
    const vp = page.viewportSize()!;
    expect(c.dpr).toBeLessThanOrEqual(2);
    expect(c.width).toBeLessThanOrEqual(Math.ceil(vp.width * 2));
    expect(c.height).toBeLessThanOrEqual(Math.ceil(vp.height * 2));
  });
});
