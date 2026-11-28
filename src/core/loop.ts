/** Boucle à pas fixe : la simulation avance par tranches de `dt`, le rendu suit l'affichage. */
export const SIM_DT = 1 / 60;
const MAX_FRAME = 0.25;
/** Nombre maximal de pas de simulation rattrapés par image (évite la « spirale de la mort »). */
export const MAX_STEPS_PER_FRAME = 2000;

export interface FrameScheduler {
  request(cb: (now: number) => void): number;
  cancel(id: number): void;
  now(): number;
}

const browserScheduler = (): FrameScheduler => ({
  request: (cb) => requestAnimationFrame(cb),
  cancel: (id) => cancelAnimationFrame(id),
  now: () => performance.now(),
});

export class FixedLoop {
  private acc = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  private suspended = false;
  /** Multiplicateur de temps (le bot de test l'accélère). */
  speed = 1;

  constructor(
    private readonly step: (dt: number) => void,
    private readonly render: (alpha: number, frameDt: number) => void,
    private readonly sched: FrameScheduler = browserScheduler(),
  ) {}

  get active(): boolean {
    return this.running && !this.suspended;
  }

  private readonly tick = (now: number): void => {
    if (!this.active) return;
    const frame = Math.max(0, Math.min((now - this.last) / 1000, MAX_FRAME));
    this.last = now;
    this.acc += frame * this.speed;
    let n = 0;
    while (this.acc >= SIM_DT && n++ < MAX_STEPS_PER_FRAME) {
      this.step(SIM_DT);
      this.acc -= SIM_DT;
    }
    // Retard irrécupérable : on l'abandonne plutôt que de l'accumuler.
    if (this.acc >= SIM_DT) this.acc = 0;
    this.render(this.acc / SIM_DT, frame);
    this.raf = this.sched.request(this.tick);
  };

  private schedule(): void {
    this.last = this.sched.now();
    this.acc = 0;
    this.raf = this.sched.request(this.tick);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    if (!this.suspended) this.schedule();
  }

  stop(): void {
    this.running = false;
    this.sched.cancel(this.raf);
  }

  /**
   * Onglet caché : on coupe complètement la boucle (ni simulation ni rendu, donc
   * ni batterie ni CPU), puis on repart sans rattraper le temps écoulé.
   */
  setSuspended(hidden: boolean): void {
    if (hidden === this.suspended) return;
    this.suspended = hidden;
    if (hidden) this.sched.cancel(this.raf);
    else if (this.running) this.schedule();
  }
}
