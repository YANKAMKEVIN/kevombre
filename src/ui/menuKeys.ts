import type { AppState } from '../app';

/**
 * Échap dans les menus : revient à l'écran précédent (même chemin que le bouton « Retour » de l'écran).
 * Rien sur l'écran titre, ni sur les écrans de fin (un appui réflexe ne doit pas faire perdre le résultat).
 * La pause (Échap en partie, Échap pour reprendre) est gérée à part.
 */
export function escapeAction(state: AppState): string | null {
  switch (state) {
    case 'levels':
      return 'title';
    case 'brief':
      return 'levels';
    case 'options':
      return 'back';
    default:
      return null;
  }
}

/**
 * Un appui sur le canvas lance-t-il un caillou ?
 * Souris : oui (clic = caillou). Doigt ou stylet : seulement en mode visée (bouton ● puis toucher la cible),
 * sinon un simple toucher sur la moitié droite de l'écran gaspillait un caillou.
 */
export function canvasThrows(pointerType: string, button: number, aiming: boolean): boolean {
  if (pointerType === 'mouse') return button === 0;
  return aiming;
}

/** Élément à focaliser à l'ouverture d'un écran : celui marqué `data-focus`, sinon le bouton principal. */
export function focusTarget(root: ParentNode): HTMLElement | null {
  for (const sel of ['[data-focus]', '.btn.primary', 'button:not([disabled])']) {
    const el = root.querySelector<HTMLElement>(sel);
    if (el) return el;
  }
  return null;
}
