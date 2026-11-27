import type { CameraState, GuardState, Loot, PlayerState } from '../sim/types';
import { PAL, rgba } from './palette';

/** Tous les dessins sont en unités monde (1 = une tuile), le contexte est déjà mis à l'échelle. */
type C = CanvasRenderingContext2D;

function shadow(g: C, x: number, y: number, rx: number, ry: number, a = 0.4): void {
  g.fillStyle = `rgba(0,0,0,${a})`;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

/** Ombre : silhouette encapuchonnée, cape violette, écharpe jade qui flotte. */
export function drawPlayer(g: C, p: PlayerState, scarf: ReadonlyArray<{ x: number; y: number }>, t: number): void {
  const { x, y } = p.pos;
  const crouch = p.mode === 'sneak' ? 0.82 : 1;
  const bob = p.moving ? Math.sin(t * (p.mode === 'run' ? 18 : 11)) * 0.025 : 0;
  shadow(g, x + 0.04, y + 0.12, 0.3 * crouch, 0.17 * crouch);
  // Écharpe (traînée).
  if (scarf.length > 1) {
    g.strokeStyle = PAL.jade;
    g.lineCap = 'round';
    for (let i = 1; i < scarf.length; i++) {
      const a = scarf[i - 1]!;
      const b = scarf[i]!;
      g.lineWidth = 0.11 * (1 - i / scarf.length) + 0.02;
      g.globalAlpha = 0.9 - i / scarf.length / 1.4;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  g.save();
  g.translate(x, y + bob);
  g.rotate(p.facing + Math.PI / 2);
  g.scale(crouch, crouch);
  // Cape.
  const grad = g.createRadialGradient(0, -0.05, 0.02, 0, 0.05, 0.34);
  grad.addColorStop(0, PAL.cloakHi);
  grad.addColorStop(1, PAL.cloak);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, -0.3);
  g.bezierCurveTo(0.3, -0.22, 0.34, 0.2, 0.2, 0.32);
  g.lineTo(-0.2, 0.32);
  g.bezierCurveTo(-0.34, 0.2, -0.3, -0.22, 0, -0.3);
  g.fill();
  // Capuche.
  g.fillStyle = '#1a1230';
  g.beginPath();
  g.arc(0, -0.04, 0.17, 0, Math.PI * 2);
  g.fill();
  // Masque et regard.
  g.fillStyle = PAL.jade;
  g.beginPath();
  g.ellipse(-0.06, -0.14, 0.03, 0.018, 0, 0, Math.PI * 2);
  g.ellipse(0.06, -0.14, 0.03, 0.018, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(63,224,197,0.55)';
  g.lineWidth = 0.025;
  g.beginPath();
  g.moveTo(-0.13, 0.05);
  g.quadraticCurveTo(0, 0.12, 0.13, 0.05);
  g.stroke();
  g.restore();
}

export function guardColor(gd: GuardState): readonly [number, number, number] {
  if (gd.mode === 'alert') return PAL.alert;
  if (gd.mode === 'suspicious' || gd.mode === 'investigate' || gd.mode === 'search' || gd.suspicion > 0.3) return PAL.wary;
  return PAL.calm;
}

/** Garde : manteau bleu nuit, casquette, lanterne. */
export function drawGuard(g: C, gd: GuardState, t: number): void {
  const { x, y } = gd.pos;
  if (gd.mode === 'stunned') {
    shadow(g, x, y + 0.08, 0.42, 0.2);
    g.save();
    g.translate(x, y);
    g.rotate(gd.facing);
    g.fillStyle = PAL.guardCoat;
    g.beginPath();
    g.ellipse(0, 0, 0.38, 0.2, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = PAL.guardCap;
    g.beginPath();
    g.arc(0.3, 0, 0.13, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.fillStyle = 'rgba(200,210,255,0.85)';
    g.font = 'bold 0.28px sans-serif';
    g.fillText('z', x + 0.2, y - 0.35 - Math.sin(t * 2) * 0.05);
    g.font = 'bold 0.2px sans-serif';
    g.fillText('z', x + 0.38, y - 0.55 - Math.sin(t * 2 + 1) * 0.05);
    return;
  }
  const moving = gd.path.length > 0;
  const bob = moving ? Math.sin(t * 9 + gd.id) * 0.02 : 0;
  shadow(g, x + 0.04, y + 0.12, 0.32, 0.18);
  g.save();
  g.translate(x, y + bob);
  g.rotate(gd.facing + Math.PI / 2);
  // Épaules.
  const grad = g.createLinearGradient(-0.3, 0, 0.3, 0);
  grad.addColorStop(0, PAL.guardCoat);
  grad.addColorStop(0.5, PAL.guardCoatHi);
  grad.addColorStop(1, PAL.guardCoat);
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(0, 0.04, 0.33, 0.2, 0, 0, Math.PI * 2);
  g.fill();
  // Épaulettes laiton.
  g.fillStyle = PAL.brass;
  g.fillRect(-0.32, -0.02, 0.1, 0.05);
  g.fillRect(0.22, -0.02, 0.1, 0.05);
  // Tête + casquette.
  g.fillStyle = PAL.skin;
  g.beginPath();
  g.arc(0, -0.02, 0.13, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = PAL.guardCap;
  g.beginPath();
  g.arc(0, 0.01, 0.135, Math.PI * 0.95, Math.PI * 2.05);
  g.fill();
  g.fillRect(-0.12, -0.16, 0.24, 0.05);
  // Lanterne tenue devant.
  g.fillStyle = PAL.lantern;
  g.beginPath();
  g.arc(0.2, -0.26, 0.055, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Icône de soupçon au-dessus d'un garde ou d'une caméra. */
export function drawSuspicion(g: C, x: number, y: number, s: number, alert: boolean, t: number): void {
  if (!alert && s < 0.04) return;
  const cy = y - 0.62;
  g.save();
  if (alert) {
    const pulse = 1 + Math.sin(t * 14) * 0.08;
    g.fillStyle = PAL.danger;
    g.beginPath();
    g.arc(x, cy, 0.2 * pulse, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.font = 'bold 0.32px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('!', x, cy + 0.01);
  } else {
    g.fillStyle = 'rgba(10,12,24,0.75)';
    g.beginPath();
    g.arc(x, cy, 0.18, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = rgba(PAL.wary, 0.95);
    g.lineWidth = 0.06;
    g.beginPath();
    g.arc(x, cy, 0.15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s);
    g.stroke();
    g.fillStyle = rgba(PAL.wary, 1);
    g.font = 'bold 0.22px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('?', x, cy + 0.01);
  }
  g.restore();
}

export function drawCamera(g: C, c: CameraState): void {
  const { x, y } = c.pos;
  g.save();
  g.translate(x, y);
  g.fillStyle = '#20243c';
  g.beginPath();
  g.arc(0, 0, 0.16, 0, Math.PI * 2);
  g.fill();
  g.rotate(c.facing);
  g.fillStyle = '#5a6188';
  g.fillRect(-0.06, -0.09, 0.3, 0.18);
  g.fillStyle = c.suspicion > 0.05 ? PAL.danger : '#7fe3ff';
  g.beginPath();
  g.arc(0.25, 0, 0.05, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function drawLoot(g: C, l: Loot, t: number, canExit: boolean): void {
  if (l.taken) return;
  const { x, y } = l.pos;
  const bob = Math.sin(t * 2.4 + x) * 0.05;
  const r = l.isTarget ? 0.24 : 0.15;
  const col = l.isTarget ? PAL.opal : PAL.gem;
  const glow = g.createRadialGradient(x, y + bob, 0, x, y + bob, r * 3.2);
  glow.addColorStop(0, l.isTarget ? 'rgba(201,182,255,0.55)' : 'rgba(127,214,255,0.45)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.beginPath();
  g.arc(x, y + bob, r * 3.2, 0, Math.PI * 2);
  g.fill();
  shadow(g, x, y + 0.2, r * 0.9, r * 0.35, 0.35);
  g.save();
  g.translate(x, y + bob);
  g.rotate(Math.sin(t * 1.3 + y) * 0.2);
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(r * 0.85, -r * 0.2);
  g.lineTo(0, r);
  g.lineTo(-r * 0.85, -r * 0.2);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(r * 0.3, -r * 0.2);
  g.lineTo(-r * 0.3, -r * 0.2);
  g.closePath();
  g.fill();
  if (l.isTarget) {
    g.strokeStyle = `hsla(${(t * 80) % 360},90%,75%,0.8)`;
    g.lineWidth = 0.03;
    g.stroke();
  }
  g.restore();
  void canExit;
}

export function drawSwitch(g: C, x: number, y: number, on: boolean): void {
  g.fillStyle = '#161a2e';
  g.fillRect(x - 0.16, y - 0.2, 0.32, 0.4);
  g.strokeStyle = PAL.brass;
  g.lineWidth = 0.03;
  g.strokeRect(x - 0.16, y - 0.2, 0.32, 0.4);
  g.fillStyle = on ? '#ffd27a' : '#3a4060';
  g.fillRect(x - 0.05, on ? y - 0.15 : y + 0.02, 0.1, 0.13);
}

export function drawExit(g: C, x: number, y: number, open: boolean, t: number): void {
  const a = open ? 0.55 + Math.sin(t * 4) * 0.2 : 0.18;
  const grad = g.createRadialGradient(x, y, 0, x, y, 0.9);
  grad.addColorStop(0, `rgba(63,224,197,${a})`);
  grad.addColorStop(1, 'rgba(63,224,197,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, 0.9, 0, Math.PI * 2);
  g.fill();
  if (open) {
    g.strokeStyle = PAL.jade;
    g.lineWidth = 0.06;
    g.beginPath();
    const o = (t * 0.8) % 1;
    g.arc(x, y, 0.15 + o * 0.35, 0, Math.PI * 2);
    g.globalAlpha = 1 - o;
    g.stroke();
    g.globalAlpha = 1;
  }
}
