import { defineConfig, devices } from '@playwright/test';

const exe = process.env.PW_CHROMIUM_PATH;
// Rendu du texte sans hinting : mêmes largeurs de texte sur le poste local et sur la CI
// (sinon les retours à la ligne diffèrent et les captures de référence divergent).
const args = ['--font-render-hinting=none'];
const launchOptions = exe ? { executablePath: exe, args } : { args };
// Port configurable : plusieurs projets peuvent tourner en parallèle sur la même machine.
const port = Number(process.env.PW_PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  // Captures de référence : un seul jeu d'images (Linux, comme la CI), par profil.
  snapshotPathTemplate: '{testDir}/captures/{arg}-{projectName}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, threshold: 0.2, animations: 'disabled', caret: 'hide' } },
  timeout: 180_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  workers: process.env.CI ? 2 : Number(process.env.PW_WORKERS ?? 2),
  use: { baseURL: `http://localhost:${port}`, launchOptions },
  webServer: {
    command: `npx vite preview --port ${port} --strictPort`,
    port,
    // Jamais de serveur réutilisé : sur une machine partagée, le port pourrait servir un autre jeu.
    reuseExistingServer: false,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions } },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions } },
  ],
});
