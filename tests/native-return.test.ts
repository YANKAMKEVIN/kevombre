import { describe, expect, it, vi } from 'vitest';
import { App, type AppState } from '../src/app';

describe('retour natif sans événement clavier synthétique', () => {
  it.each([
    ['levels', 'title'],
    ['brief', 'levels'],
    ['options', 'back'],
  ] as const)('revient de %s par l’action %s', (state, action) => {
    const app = { state, action: vi.fn(), pause: vi.fn(), resume: vi.fn() };
    App.prototype.retour.call(app as unknown as App, 'echap');
    expect(app.action).toHaveBeenCalledOnce();
    expect(app.action).toHaveBeenCalledWith(action);
  });

  it('met en pause et reprend sans réveiller l’audio ni réémettre une touche', () => {
    const app = { state: 'playing' as AppState, action: vi.fn(), pause: vi.fn(), resume: vi.fn() };
    App.prototype.retour.call(app as unknown as App, 'echap');
    expect(app.pause).toHaveBeenCalledOnce();
    app.state = 'paused';
    App.prototype.retour.call(app as unknown as App, 'echap');
    expect(app.resume).toHaveBeenCalledOnce();
    App.prototype.retour.call(app as unknown as App, 'rien');
    expect(app.resume).toHaveBeenCalledOnce();
  });
});
