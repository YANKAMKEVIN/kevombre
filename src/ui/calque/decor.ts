/**
 * Habillage « plan de cambriolage sur calque » : fragments HTML décoratifs, purs (aucun DOM).
 * Les menus sont des feuilles de calque posées sur le plan d'architecte du bâtiment ; le trajet du
 * casse y est tracé en pointillés et le faisceau d'une lampe torche le parcourt lentement.
 * Rien ici ne porte d'information : tout est caché aux lecteurs d'écran (`aria-hidden`).
 */

/** Point du plan, en pourcentage de l'écran (0 à 100). */
export interface PointPlan {
  x: number;
  y: number;
}

/**
 * Trajet du casse sur le plan de l'accueil : de l'entrée de service (en bas) à la pièce maîtresse (la croix).
 * Une seule source : le tracé en pointillés et la ronde de la torche en sortent tous les deux.
 */
export const TRAJET: readonly PointPlan[] = [
  { x: 14, y: 97 },
  { x: 14, y: 80 },
  { x: 30, y: 62 },
  { x: 66, y: 62 },
  { x: 82, y: 40 },
  { x: 82, y: 9 },
];

/** Murs du plan (segments orthogonaux, boîte de 100 × 100 étirée à l'écran, traits d'épaisseur constante). */
const MURS =
  'M5 4H95V96H22M8 96H5V4M5 30H40M50 30H60V4M60 30V52M60 52H74M88 52H95M36 30V56M36 68V72H5M36 72H60V96M60 72H70M84 72H95';
/** Battants de portes et cotes (traits fins). */
const DETAILS = 'M40 30L47 24M74 52L80 46M70 72L77 78M8 96L14 91M2 4V96M1 4H3M1 96H3M5 99H95M5 98.4V99.6M95 98.4V99.6';

/** Chemin SVG du trajet. */
export function cheminTrajet(points: readonly PointPlan[] = TRAJET): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join('');
}

/** Étapes de la ronde de la torche : `--x0`, `--y0`… en unités d'écran, lues par l'animation CSS. */
export function rondeTorche(points: readonly PointPlan[] = TRAJET): string {
  return points.map((p, i) => `--x${i}:${p.x}vw;--y${i}:${p.y}vh`).join(';');
}

/** Plan d'architecte de l'accueil : murs, trajet en pointillés, croix sur la cible, faisceau de la torche. */
export function planFond(): string {
  const cible = TRAJET[TRAJET.length - 1]!;
  const c = (dx: number, dy: number): string => `${cible.x + dx} ${cible.y + dy}`;
  return `
    <div class="plan" aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
        <path class="plan-murs" d="${MURS}"/>
        <path class="plan-details" d="${DETAILS}"/>
        <path class="plan-trajet" d="${cheminTrajet()}"/>
        <path class="plan-cible" d="M${c(-2.2, -1.2)}L${c(2.2, 1.2)}M${c(2.2, -1.2)}L${c(-2.2, 1.2)}"/>
      </svg>
      <i class="torche" style="${rondeTorche()}"></i>
    </div>`;
}

/** Cartouche d'architecte : une rangée de cases (référence du plan, échelle, date…). */
export function cartouche(cases: readonly string[]): string {
  return `<div class="cartouche" aria-hidden="true">${cases.map((c) => `<span>${c}</span>`).join('')}</div>`;
}

/**
 * Cote : un trait de mesure terminé par deux butées, sa valeur au milieu.
 * `lisible` : la valeur est un vrai texte du jeu (lu par les lecteurs d'écran), pas un décor.
 */
export function cote(valeur: string, lisible = false): string {
  return lisible
    ? `<p class="cote"><span>${valeur}</span></p>`
    : `<div class="cote" aria-hidden="true"><span>${valeur}</span></div>`;
}
