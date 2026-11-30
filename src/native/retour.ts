import type { AppState } from '../app';

/** Bouton retour d'Android : ce qu'il fait selon l'écran (logique pure, testée). */
export type ActionRetour = 'quitter' | 'echap' | 'rien';

export interface EtatRetour {
  ecran: AppState;
}

/**
 * Comme Échap : en casse il met en pause (dans la pause, il reprend), dans les menus il revient à
 * l'écran précédent ; au titre il quitte l'appli. Sur les écrans de fin (pris, réussite, épilogue)
 * il ne fait rien, comme Échap : un appui réflexe ne doit pas faire perdre le résultat.
 */
export function actionRetour(e: EtatRetour): ActionRetour {
  switch (e.ecran) {
    case 'title':
      return 'quitter';
    case 'caught':
    case 'result':
    case 'finale':
      return 'rien';
    default:
      return 'echap';
  }
}
