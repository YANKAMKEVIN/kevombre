/** Direction artistique : « Art déco nocturne ». Indigo profond, laiton, sodium chaud, jade. */
export const PAL = {
  night: '#070914',
  ink: '#0d1022',
  wallTop: '#1e2142',
  wallTopHi: '#343a6a',
  wallFace: '#2a2546',
  wallFaceLo: '#14122a',
  brass: '#d9a441',
  brassDim: '#8a6a2c',
  marbleA: '#2a2f4a',
  marbleB: '#252a43',
  marbleVein: 'rgba(210,200,255,0.06)',
  carpet: '#4b1830',
  carpetHi: '#64223f',
  carpetGold: '#b88a3a',
  gravel: '#3a3f4f',
  gravelSpeck: '#59607a',
  wood: '#4a2f22',
  woodHi: '#6b4430',
  glass: 'rgba(150,220,255,0.18)',
  jade: '#3fe0c5',
  jadeDeep: '#159a8a',
  cloak: '#2b1f4a',
  cloakHi: '#463272',
  skin: '#e3b48f',
  guardCoat: '#1d2a4d',
  guardCoatHi: '#30437a',
  guardCap: '#11182f',
  lantern: '#ffcf7a',
  calm: [255, 196, 110] as const,
  wary: [255, 150, 60] as const,
  alert: [255, 64, 84] as const,
  camCalm: [120, 220, 255] as const,
  gem: '#7fd6ff',
  opal: '#c9b6ff',
  danger: '#ff4054',
};

export const FONT_TITLE = '"Cinzel", "Cormorant Garamond", Georgia, serif';
export const FONT_UI = '"Manrope", "Segoe UI", system-ui, sans-serif';

/** Teinte d'éclairage selon le niveau (0..360) → rgb des lampes. */
export function lampColor(hue: number): [number, number, number] {
  // Sodium chaud teinté légèrement par l'ambiance du niveau.
  const h = (((hue % 360) + 360) % 360) / 360;
  const warm = [255, 196, 120];
  const tint = hslToRgb(h, 0.7, 0.7);
  return [0, 1, 2].map((i) => Math.round(warm[i]! * 0.75 + tint[i]! * 0.25)) as [number, number, number];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const f = (n: number): number => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

export const rgba = (c: readonly [number, number, number] | readonly number[], a: number): string =>
  `rgba(${c[0]},${c[1]},${c[2]},${a})`;
