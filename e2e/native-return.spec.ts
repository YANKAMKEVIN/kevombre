import { expect, test } from '@playwright/test';

test('retours natifs répétés : options, carte, briefing, pause et reprise sans touche synthétique', async ({ page }) => {
  await page.addInitScript(() => {
    // Même détection de plateforme que dans la WebView, sans exécuter de plugin natif.
    Object.assign(window, { androidBridge: { postMessage: () => {} }, syntheticKeys: 0 });
    window.addEventListener('keydown', () => {
      (window as unknown as { syntheticKeys: number }).syntheticKeys++;
    });
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/natif/);
  const back = () => page.evaluate(() => document.dispatchEvent(new Event('kevretour')));
  for (let i = 0; i < 5; i++) {
    await page.getByTestId('levels').click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'levels');
    await back();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'title');
  }
  await page.getByRole('button', { name: /options/i }).click();
  await back();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'title');
  await page.getByTestId('play').click();
  await back();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'levels');
  await page.getByTestId('level-0').click();
  await page.getByTestId('start').click();
  await back();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'paused');
  await back();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
  expect(await page.evaluate(() => (window as unknown as { syntheticKeys: number }).syntheticKeys)).toBe(0);
});
