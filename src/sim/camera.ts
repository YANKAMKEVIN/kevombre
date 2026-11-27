import type { CameraDef } from '../world/types';
import type { ViewCone } from './perception';
import type { CameraState } from './types';

export const CAMERA_HALF_ANGLE = (26 * Math.PI) / 180;
const DEG = Math.PI / 180;

export function createCamera(id: number, def: CameraDef): CameraState {
  return {
    id,
    pos: { x: def.at[0] + 0.5, y: def.at[1] + 0.5 },
    base: def.angle * DEG,
    sweep: def.sweep * DEG,
    period: Math.max(1, def.period),
    range: def.range ?? 6,
    facing: def.angle * DEG,
    phase: 0,
    suspicion: 0,
    seesPlayer: false,
    cooldown: 0,
  };
}

export function cameraCone(c: CameraState): ViewCone {
  return { pos: c.pos, facing: c.facing, halfAngle: CAMERA_HALF_ANGLE, range: c.range };
}

/** Orientation de la caméra à l'instant `phase` (0..1 = un aller-retour). */
export function cameraFacingAt(c: CameraState, phase: number): number {
  return c.base + Math.sin(phase * Math.PI * 2) * (c.sweep / 2);
}

/** Met à jour le balayage et la jauge. Renvoie vrai si la caméra déclenche l'alarme. */
export function updateCamera(c: CameraState, sees: boolean, rate: number, dt: number): boolean {
  c.seesPlayer = sees;
  if (c.cooldown > 0) {
    c.cooldown -= dt;
    return false;
  }
  if (!sees || c.suspicion < 0.15) c.phase = (c.phase + dt / c.period) % 1;
  c.facing = cameraFacingAt(c, c.phase);
  if (sees) c.suspicion = Math.min(1, c.suspicion + rate * dt * 1.1);
  else c.suspicion = Math.max(0, c.suspicion - 0.3 * dt);
  if (c.suspicion >= 1) {
    c.suspicion = 0;
    c.cooldown = 5;
    return true;
  }
  return false;
}
