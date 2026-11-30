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

/**
 * Tab dans un écran : le focus tourne en boucle sur ses commandes au lieu de sortir de la page
 * (vers la barre d'adresse : la fenêtre perdait le focus, la partie se mettait en pause et le clavier
 * ne revenait plus au jeu). Rend l'élément à focaliser, ou null s'il n'y a rien (Tab est alors ignoré).
 */
export function tabTarget<T>(items: readonly T[], active: T | null, backwards: boolean): T | null {
  if (items.length === 0) return null;
  const i = active === null ? -1 : items.indexOf(active);
  if (i < 0) return backwards ? items[items.length - 1]! : items[0]!;
  return items[(i + (backwards ? items.length - 1 : 1)) % items.length]!;
}

/** Commandes atteignables au clavier dans un écran (visibles et actives). */
export function focusables(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]')].filter(
    (el) => !(el as HTMLButtonElement).disabled && el.tabIndex >= 0 && el.getClientRects().length > 0,
  );
}
