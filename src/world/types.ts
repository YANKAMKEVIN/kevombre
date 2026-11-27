/** Données de niveau, telles qu'écrites par le level designer. Coordonnées en tuiles. */
export type Cell = readonly [number, number];

export interface GuardDef {
  /** Points de ronde (centre des cases). */
  patrol: readonly Cell[];
  /** Pause (s) à chaque point. */
  wait?: number;
  /** Orientations à regarder pendant la pause (degrés), facultatif. */
  lookAround?: boolean;
}

export interface CameraDef {
  at: Cell;
  /** Direction centrale en degrés (0 = est, 90 = sud). */
  angle: number;
  /** Amplitude de balayage totale en degrés. */
  sweep: number;
  /** Durée d'un aller-retour (s). */
  period: number;
  range?: number;
}

export interface SwitchDef {
  at: Cell;
  group: number;
}

export interface LevelDef {
  id: string;
  name: string;
  subtitle: string;
  /** Conseils affichés au briefing. */
  brief: readonly string[];
  map: readonly string[];
  guards: readonly GuardDef[];
  cameras?: readonly CameraDef[];
  switches?: readonly SwitchDef[];
  gadgets: { pebbles: number; smoke: number };
  /** Temps de référence (s) pour le classement. */
  parTime: number;
  /** Teinte d'ambiance (0..360) appliquée à l'éclairage. */
  hue: number;
}
