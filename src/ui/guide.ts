/**
 * Premier geste guidé (module pur, sans DOM) : le premier casse sert de tutoriel.
 * Tant que le joueur n'a jamais bougé l'Ombre, on lui montre quoi faire : au doigt, une main
 * fantôme sur la zone du joystick (le reste de l'écran assombri) ; au clavier, les touches.
 * Dès le premier pas, le guidage s'efface et ne revient plus (drapeau dans la sauvegarde).
 */

/** Ce que le guidage désigne : la zone du joystick, les touches du clavier, ou rien. */
export type GuideStep = 'stick' | 'keys' | null;

export interface GuideContext {
  /** Le tutoriel a déjà été fait sur cet appareil (sauvegarde). */
  tutorialDone: boolean;
  /** Casse en cours (le guidage n'existe que dans le premier). */
  levelIndex: number;
  /** Une partie est en cours (pas de guidage en pause ni sur les menus). */
  playing: boolean;
  /** Rejeu regardé ou bot aux commandes : personne à guider. */
  spectating: boolean;
  /** Commandes tactiles affichées (téléphone, tablette, appli Android). */
  touch: boolean;
  /** Distance (en tuiles) parcourue par l'Ombre depuis son point de départ. */
  moved: number;
}

/** Distance à parcourir (en tuiles) pour que le premier geste compte comme fait. */
export const FIRST_STEP_DISTANCE = 0.5;

/** Le premier geste est fait : l'Ombre a vraiment bougé, aux commandes du joueur. */
export function firstStepDone(c: GuideContext): boolean {
  return !c.spectating && c.playing && c.levelIndex === 0 && c.moved >= FIRST_STEP_DISTANCE;
}

/** Ce qu'il faut montrer maintenant (null : rien). */
export function guideStep(c: GuideContext): GuideStep {
  if (c.tutorialDone || c.spectating || !c.playing || c.levelIndex !== 0) return null;
  if (c.moved >= FIRST_STEP_DISTANCE) return null;
  return c.touch ? 'stick' : 'keys';
}

/** Main fantôme (index tendu vers le haut), dessinée dans une boîte de 64 × 64. */
export const HAND_PATH =
  'M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z';
