import { firstStepDone, guideStep, HAND_PATH, type GuideContext, type GuideStep } from './guide';

/**
 * Guidage du premier geste (DOM) : main fantôme sur la zone du joystick, cible éclairée et reste
 * assombri au doigt ; touches à l'écran au clavier. Rien ne prend le toucher (`pointer-events: none`) :
 * le pouce posé « à travers » la main attrape bien le joystick.
 */
export class Coach {
  readonly root: HTMLElement;
  private step: GuideStep = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'coach';
    this.root.dataset.testid = 'coach';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="coach-veil"></div>
      <svg class="coach-hand" data-testid="coach-hand" viewBox="0 0 64 64" aria-hidden="true"><path d="${HAND_PATH}"/></svg>
      <p class="coach-tip coach-tip-touch" role="note">Glissez le pouce ici pour avancer dans l’ombre</p>
      <p class="coach-tip coach-tip-keys" role="note"><kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd> ou <kbd>↑</kbd><kbd>↓</kbd> : avancez dans l’ombre</p>`;
    parent.appendChild(this.root);
  }

  /** Montre ou cache le guidage ; renvoie vrai à l'instant où le premier geste vient d'être fait. */
  update(c: GuideContext): boolean {
    const next = guideStep(c);
    if (next !== this.step) {
      this.step = next;
      this.root.hidden = next === null;
      if (next) this.root.dataset.step = next;
    }
    return !c.tutorialDone && firstStepDone(c);
  }
}
