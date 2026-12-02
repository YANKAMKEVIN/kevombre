import type { Page } from '@playwright/test';

/**
 * Textes visibles qui se chevauchent à l'écran (écart 3 du comparatif top 10 : aucun leader ne laisse
 * un titre passer sur le HUD). On compare les éléments qui portent du texte en propre, visibles
 * (visibility, opacité composée), dans la fenêtre ; un élément et son ancêtre ne comptent pas.
 */
export function chevauchements(page: Page, tolerance = 4): Promise<string[]> {
  return page.evaluate((tol) => {
    const visibles: { el: Element; r: DOMRect; t: string }[] = [];
    for (const el of document.querySelectorAll('body *')) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      let op = 1;
      for (let e: Element | null = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
      if (op < 0.05) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) continue;
      visibles.push({ el, r, t: (el.textContent ?? '').trim().slice(0, 30) });
    }
    const out: string[] = [];
    for (let i = 0; i < visibles.length; i++)
      for (let j = i + 1; j < visibles.length; j++) {
        const a = visibles[i]!,
          b = visibles[j]!;
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > tol && h > tol) out.push(`« ${a.t} » sur « ${b.t} »`);
      }
    return out;
  }, tolerance);
}
