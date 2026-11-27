/** Boucle à pas fixe : la simulation avance par tranches de `dt`, le rendu suit l'affichage. */
export const SIM_DT = 1 / 60;
const MAX_FRAME = 0.25;

export class FixedLoop {
  private acc = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  /** Multiplicateur de temps (le bot de test l'accélère). */
  speed = 1;

  constructor(
    private readonly step: (dt: number) => void,
    private readonly render: (alpha: number, frameDt: number) => void,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now: number): void => {
      if (!this.running) return;
      const frame = Math.min((now - this.last) / 1000, MAX_FRAME);
      this.last = now;
      this.acc += frame * this.speed;
      let guard = 0;
      while (this.acc >= SIM_DT && guard++ < 2000) {
        this.step(SIM_DT);
        this.acc -= SIM_DT;
      }
      this.render(this.acc / SIM_DT, frame);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
