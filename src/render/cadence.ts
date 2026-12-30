/** Le décor des menus reste animé sans saturer la WebView avec les halos du jeu. */
export const MENU_FRAME_DT = 1 / 15;

export class RenderCadence {
  private elapsed = 0;
  private dirty = true;

  invalidate(): void {
    this.dirty = true;
  }

  /** null = conserver l'image précédente ; sinon, temps écoulé depuis son rendu. */
  next(dt: number, playing: boolean): number | null {
    this.elapsed += dt;
    if (!playing && !this.dirty && this.elapsed + 1e-9 < MENU_FRAME_DT) return null;
    const elapsed = this.elapsed;
    this.elapsed = 0;
    this.dirty = false;
    return elapsed;
  }
}
