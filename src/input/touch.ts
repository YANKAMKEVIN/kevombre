import type { InputState } from './input';

export interface TouchCallbacks {
  onThrowButton: () => void;
  onAimTap: (clientX: number, clientY: number) => void;
  onPause: () => void;
}

/**
 * Contrôles tactiles : joystick dynamique à gauche (l'amplitude règle l'allure),
 * boutons Action (maintenu), Caillou (visée par tap) et Fumigène à droite.
 */
export class TouchControls {
  readonly root: HTMLElement;
  private stickId: number | null = null;
  private origin = { x: 0, y: 0 };
  private readonly base: HTMLElement;
  private readonly knob: HTMLElement;
  readonly pebbleCount: HTMLElement;
  readonly smokeCount: HTMLElement;
  readonly actionBtn: HTMLElement;
  private readonly radius = 58;

  constructor(
    parent: HTMLElement,
    private readonly input: InputState,
    private readonly cb: TouchCallbacks,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch';
    this.root.innerHTML = `
      <div class="stick-zone" data-testid="stick-zone"></div>
      <div class="stick-base"><div class="stick-knob"></div></div>
      <div class="touch-buttons">
        <button class="tbtn tbtn-action" data-testid="btn-action" aria-label="Action"><span class="ico">✋</span><span class="lbl">Action</span></button>
        <button class="tbtn tbtn-pebble" data-testid="btn-pebble" aria-label="Caillou"><span class="ico">●</span><span class="cnt">0</span></button>
        <button class="tbtn tbtn-smoke" data-testid="btn-smoke" aria-label="Fumigène"><span class="ico">☁</span><span class="cnt">0</span></button>
      </div>`;
    parent.appendChild(this.root);
    this.base = this.root.querySelector('.stick-base') as HTMLElement;
    this.knob = this.root.querySelector('.stick-knob') as HTMLElement;
    this.pebbleCount = this.root.querySelector('.tbtn-pebble .cnt') as HTMLElement;
    this.smokeCount = this.root.querySelector('.tbtn-smoke .cnt') as HTMLElement;
    this.actionBtn = this.root.querySelector('.tbtn-action') as HTMLElement;
    const zone = this.root.querySelector('.stick-zone') as HTMLElement;

    zone.addEventListener('pointerdown', (e) => this.stickStart(e));
    window.addEventListener('pointermove', (e) => this.stickMove(e));
    window.addEventListener('pointerup', (e) => this.stickEnd(e));
    window.addEventListener('pointercancel', (e) => this.stickEnd(e));

    const hold = (el: HTMLElement, on: (v: boolean) => void): void => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture?.(e.pointerId);
        el.classList.add('down');
        on(true);
      });
      const up = (): void => {
        el.classList.remove('down');
        on(false);
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    };
    hold(this.actionBtn, (v) => {
      this.input.interactButton = v;
      this.input.lastDevice = 'touch';
    });
    const pebble = this.root.querySelector('.tbtn-pebble') as HTMLElement;
    pebble.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.input.lastDevice = 'touch';
      this.cb.onThrowButton();
    });
    const smoke = this.root.querySelector('.tbtn-smoke') as HTMLElement;
    smoke.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.input.lastDevice = 'touch';
      this.input.queueSmoke();
    });
  }

  private stickStart(e: PointerEvent): void {
    if (this.input.aiming) {
      this.cb.onAimTap(e.clientX, e.clientY);
      return;
    }
    if (this.stickId !== null) return;
    e.preventDefault();
    this.stickId = e.pointerId;
    this.input.lastDevice = 'touch';
    this.origin = { x: e.clientX, y: e.clientY };
    this.base.style.transform = `translate(${e.clientX - this.radius}px, ${e.clientY - this.radius}px)`;
    this.base.classList.add('on');
    this.knob.style.transform = 'translate(0px, 0px)';
  }

  private stickMove(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return;
    let dx = e.clientX - this.origin.x;
    let dy = e.clientY - this.origin.y;
    const d = Math.hypot(dx, dy);
    if (d > this.radius) {
      dx = (dx / d) * this.radius;
      dy = (dy / d) * this.radius;
    }
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    this.input.joystick = { x: dx / this.radius, y: dy / this.radius };
  }

  private stickEnd(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return;
    this.stickId = null;
    this.input.joystick = { x: 0, y: 0 };
    this.base.classList.remove('on');
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? '' : 'none';
  }
}
