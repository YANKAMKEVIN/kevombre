import type { App } from './app';
import { canvasThrows, escapeAction, focusables, tabTarget } from './ui/menuKeys';

/** Branche clavier, souris, doigt, onglet et réglages sur l'application. */
export function bindAppEvents(app: App, canvas: HTMLCanvasElement, ui: HTMLElement): void {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      // Le focus reste dans l'écran ouvert (aucun en partie : Tab n'y fait rien).
      e.preventDefault();
      const items = app.state === 'playing' ? [] : focusables(ui);
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      tabTarget(items, active, e.shiftKey)?.focus();
      return;
    }
    if (e.repeat) return;
    app.audio.unlock();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (app.state === 'playing') app.pause();
      else if (app.state === 'paused') app.resume();
      else if (e.code === 'Escape') {
        const back = escapeAction(app.state);
        if (back) app.action(back);
      }
      return;
    }
    if (app.state === 'playing') {
      if (e.code === 'KeyF')
        app.input.queueThrow(app.input.fallbackThrow(app.game.player.pos, app.game.player.facing, performance.now()));
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      app.input.keyDown(e.code);
    }
  });
  window.addEventListener('keyup', (e) => app.input.keyUp(e.code));
  window.addEventListener('blur', () => {
    app.input.clear();
    if (app.state === 'playing') app.pause();
  });
  // Onglet caché : pause, plus aucune image ni pas de simulation.
  document.addEventListener('visibilitychange', () => app.veille(document.hidden));
  canvas.addEventListener('mousemove', (e) => {
    app.input.cursor = app.renderer.screenToWorld(e.clientX, e.clientY);
    app.input.cursorTime = performance.now();
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (app.state !== 'playing') return;
    // Au doigt, pas d'événements souris de compatibilité (ils lançaient un caillou à chaque toucher).
    if (e.pointerType !== 'mouse') e.preventDefault();
    if (!canvasThrows(e.pointerType, e.button, app.input.aiming)) return;
    if (e.pointerType !== 'mouse') app.input.lastDevice = 'touch';
    app.input.queueThrow(app.renderer.screenToWorld(e.clientX, e.clientY));
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('resize', () => app.renderer.resize());

  document.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!el) return;
    app.audio.unlock();
    app.action(el.dataset.action ?? '', el);
  });
  ui.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    const key = el.dataset.setting;
    if (!key) return;
    const s = app.save.data.settings as unknown as Record<string, number | boolean>;
    s[key] = el.type === 'checkbox' ? el.checked : Number(el.value);
    app.save.save();
    app.applySettings();
  });
}
