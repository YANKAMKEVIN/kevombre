import type { HeistResult } from '../sim/score';
import type { SaveStore } from '../save/save';
import type { LevelDef } from '../world/types';
import { cartouche, cote, planFond } from './calque/decor';
import { escapeHtml, formatTime, ROMAN, stars } from './format';
import { caughtReason, nextReward, performanceLine, WIN_TITLES } from './praise';

/** Illustration servie depuis `public/art/` (fond CSS : si le fichier manque, le dégradé reste). */
export function artUrl(id: string): string {
  return `art/${id.replace(/[^a-z0-9-]/g, '')}.webp`;
}
function artStyle(id: string): string {
  // Résolu contre le document : une URL relative dans une variable CSS le serait contre la feuille de style.
  const url = typeof document === 'undefined' ? artUrl(id) : new URL(artUrl(id), document.baseURI).href;
  return `style="--art:url('${url}')"`;
}

/** Élément d'une file d'apparition : il arrive `i` × 300 ms après l'ouverture de l'écran. */
const seq = (i: number): string => `data-seq style="--i:${i}"`;

/** Casse proposé par le bouton principal de l'accueil. */
export interface NextHeist {
  index: number;
  name: string;
}

/** Gabarits des écrans (DOM). Les boutons portent `data-action` ; l'app délègue les clics. */
export function titleScreen(canContinue: boolean, next: NextHeist = { index: 0, name: '' }): string {
  const sub = next.name
    ? `<small class="btn-sub">Casse ${ROMAN[next.index] ?? next.index + 1} · ${escapeHtml(next.name)}</small>`
    : '';
  // Le verbe du jeu : on ne « joue » pas un cambriolage, on passe à l'acte.
  return `
  <section class="screen title-screen" data-screen="title">
    ${planFond()}
    <div class="logo-wrap calque">
      ${cartouche(['Plan n° 07', 'Éch. 1:50', 'Sans lune'])}
      <h1 class="logo" aria-label="Pénombre"><span aria-hidden="true">pén</span><span class="logo-ombre" aria-hidden="true">OMBRE</span></h1>
      ${cote('Cambriolages au clair de lune', true)}
      <figure class="reperage" ${artStyle('titre')}><figcaption>Repérage · les toits, 23 h 40</figcaption></figure>
    </div>
    <nav class="menu calque" aria-label="Menu principal">
      <button class="btn primary btn-play" data-action="play" data-testid="play"><span>${canContinue ? 'Reprendre le casse' : 'Passer à l’acte'}</span>${sub}</button>
      <div class="menu-more">
        <button class="btn small" data-action="levels" data-testid="levels">Les casses</button>
        <button class="btn small" data-action="options">Options</button>
      </div>
    </nav>
    <p class="hint">Clavier : ZQSD/WASD · Maj courir · C discrétion · E action · F caillou · R fumigène</p>
  </section>`;
}

export function levelsScreen(levels: readonly LevelDef[], save: SaveStore, notice = ''): string {
  const ids = levels.map((l) => l.id);
  // Clavier : la carte s'ouvre sur le dernier casse débloqué.
  let current = 0;
  for (let i = 0; i < levels.length; i++) if (save.isUnlocked(ids, i)) current = i;
  const cards = levels
    .map((l, i) => {
      const rec = save.record(l.id);
      const open = save.isUnlocked(ids, i);
      return `
      <button class="card ${open ? '' : 'locked'}" ${artStyle(l.id)} ${open ? `data-action="brief" data-level="${i}"` : 'disabled'} data-testid="level-${i}"${i === current ? ' data-focus' : ''}>
        <span class="card-photo"></span>
        <span class="card-num">${ROMAN[i] ?? i + 1}</span>
        <span class="card-name">${escapeHtml(l.name)}</span>
        <span class="card-sub">${escapeHtml(l.subtitle)}</span>
        <span class="card-stars">${stars(rec.stars)}</span>
        <span class="card-time">${rec.bestTime !== null ? `Record ${formatTime(rec.bestTime)}` : open ? 'Jamais tenté' : '🔒 Verrouillé'}</span>
      </button>`;
    })
    .join('');
  const total = levels.reduce((s, l) => s + save.record(l.id).stars, 0);
  return `
  <section class="screen levels-screen" data-screen="levels">
    <header class="screen-head calque">
      <button class="btn small" data-action="title">‹ Retour</button>
      <h2>Les casses</h2>
      <span class="total">★ ${total}/${levels.length * 3}</span>
    </header>
    ${notice ? `<p class="notice" role="alert" data-testid="notice">${escapeHtml(notice)}</p>` : ''}
    <div class="cards">${cards}</div>
    <div class="row replay-row calque">
      <button class="btn small ghost" data-action="import-replay" data-testid="import-replay">Regarder un rejeu</button>
    </div>
  </section>`;
}

export function briefScreen(level: LevelDef, index: number): string {
  return `
  <section class="screen brief-screen" data-screen="brief">
    <div class="panel with-art">
      <div class="panel-art" ${artStyle(level.id)}></div>
      ${cartouche(['Ordre de mission', 'Trajet prévu'])}
      <div class="panel-num">Casse ${ROMAN[index] ?? index + 1}</div>
      <h2>${escapeHtml(level.name)}</h2>
      <p class="sub">${escapeHtml(level.subtitle)}</p>
      <ul class="tips">${level.brief.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
      <div class="kit">
        <span>● Cailloux ×${level.gadgets.pebbles}</span>
        <span>☁ Fumigènes ×${level.gadgets.smoke}</span>
        <span>⏱ Référence ${formatTime(level.parTime)}</span>
      </div>
      <div class="row">
        <button class="btn ghost" data-action="levels">Carte</button>
        <button class="btn primary" data-action="start" data-testid="start">Entrer</button>
      </div>
    </div>
  </section>`;
}

export function pauseScreen(): string {
  return `
  <section class="screen pause-screen" data-screen="pause">
    <div class="panel narrow">
      ${cartouche(['Casse en cours', 'Lampe éteinte'])}
      <h2>Pause</h2>
      <button class="btn primary" data-action="resume" data-testid="resume">Reprendre</button>
      <button class="btn" data-action="restart">Recommencer</button>
      <button class="btn" data-action="options">Options</button>
      <button class="btn ghost" data-action="levels">Se replier</button>
    </div>
  </section>`;
}

export interface ReplayInfo {
  /** Vrai si la partie affichée était un rejeu importé. */
  watching: boolean;
  check: 'faithful' | 'diverged' | 'unknown';
}

/** Bouton d'export et, après un rejeu regardé, le verdict de vérification. */
export function replayBlock(info: ReplayInfo): string {
  const verdict =
    info.check === 'faithful'
      ? '<p class="replay-check ok" data-testid="replay-check">✓ Rejeu fidèle : même partie, au pas près.</p>'
      : info.check === 'diverged'
        ? '<p class="replay-check bad" data-testid="replay-check">✗ Le rejeu a divergé (fichier modifié ou autre version du jeu).</p>'
        : '';
  return `${info.watching ? '<div class="panel-num">Rejeu</div>' : ''}${verdict}
      <button class="btn small ghost" data-action="export-replay" data-testid="export-replay">Exporter le rejeu</button>`;
}

const NO_REPLAY: ReplayInfo = { watching: false, check: 'unknown' };

export function caughtScreen(
  replay: ReplayInfo = NO_REPLAY,
  reason = caughtReason({ lit: false, running: false, alarm: false }),
): string {
  return `
  <section class="screen caught-screen" data-screen="caught">
    <div class="panel narrow danger">
      <div class="portrait" ${artStyle('garde')}></div>
      ${cartouche(['Plan compromis', 'À revoir'])}
      <h2>Pris la main dans le sac</h2>
      <p class="sub why" data-testid="caught-why"><b aria-hidden="true">!</b> ${escapeHtml(reason.why)}</p>
      <p class="rule" data-testid="caught-rule"><b aria-hidden="true">◆</b> ${escapeHtml(reason.rule)}</p>
      <button class="btn primary" data-action="restart" data-testid="retry">Réessayer</button>
      <button class="btn ghost" data-action="levels">Carte</button>
      ${replayBlock(replay)}
    </div>
  </section>`;
}

export function resultScreen(
  level: LevelDef,
  r: HeistResult,
  hasNext: boolean,
  newRecord: boolean,
  replay: ReplayInfo = NO_REPLAY,
  title: string = WIN_TITLES[0],
  nextName: string | null = null,
): string {
  // Les éléments arrivent en file (300 ms d'écart), la prochaine récompense en dernier ;
  // les boutons, eux, sont là tout de suite : la célébration ne bloque jamais la main.
  return `
  <section class="screen result-screen" data-screen="result">
    <div class="panel with-portrait">
      <div class="portrait side" ${artStyle('ombre')}></div>
      <div class="res-col">
      <div class="panel-num" ${seq(0)} data-testid="win-title">${escapeHtml(title)}</div>
      <h2 ${seq(1)}>${escapeHtml(level.name)}</h2>
      <div class="big-stars" ${seq(2)} data-stars="${r.stars}" aria-label="${r.stars} étoile${r.stars > 1 ? 's' : ''} sur 3">${stars(r.stars)}</div>
      <p class="perf" ${seq(3)} data-testid="performance">${escapeHtml(performanceLine(r, level.parTime))}</p>
      <div class="rank" ${seq(4)}>Rang : <strong>${escapeHtml(r.rank)}</strong></div>
      <dl class="stats" ${seq(5)}>
        <div><dt>Temps</dt><dd>${formatTime(r.time)}${newRecord ? ' <em>record</em>' : ''}</dd></div>
        <div><dt>Butin</dt><dd>${r.loot}/${r.lootTotal}</dd></div>
        <div><dt>Alarmes</dt><dd>${r.alarms}</dd></div>
        <div><dt>Gardes neutralisés</dt><dd>${r.takedowns}</dd></div>
      </dl>
      </div>
      <div class="res-col">
      <ul class="goals" ${seq(6)}>
        <li class="ok">✓ S’évader avec la pièce maîtresse</li>
        <li class="${r.allLoot ? 'ok' : ''}">${r.allLoot ? '✓' : '✗'} Rafler tout le butin</li>
        <li class="${r.ghost ? 'ok' : ''}">${r.ghost ? '✓' : '✗'} Aucune alarme</li>
      </ul>
      <p class="reward" ${seq(7)} data-testid="reward"><b aria-hidden="true">➜</b> ${escapeHtml(nextReward(r, level.parTime, nextName))}</p>
      <div class="row">
        <button class="btn ghost" data-action="restart">Rejouer</button>
        ${hasNext ? '<button class="btn primary" data-action="next" data-testid="next">Casse suivant</button>' : '<button class="btn primary" data-action="finale" data-testid="next">Épilogue</button>'}
      </div>
      ${replayBlock(replay)}
      </div>
    </div>
  </section>`;
}

export function finaleScreen(totalStars: number, max: number): string {
  return `
  <section class="screen finale-screen" data-screen="finale">
    <div class="panel with-art">
      <div class="panel-art" ${artStyle('fin')}></div>
      ${cartouche(['Dossier classé', 'Six plans sur six'])}
      <div class="panel-num">Épilogue</div>
      <h2>La ville ne saura jamais</h2>
      <p class="sub">Le Cœur d’opale a disparu à l’aube. Les journaux parlent d’un fantôme à l’écharpe jade.</p>
      <div class="big-stars">★ ${totalStars}/${max}</div>
      <button class="btn primary" data-action="levels">Revoir les casses</button>
    </div>
  </section>`;
}

export function optionsScreen(save: SaveStore): string {
  const s = save.data.settings;
  return `
  <section class="screen options-screen" data-screen="options">
    <div class="panel narrow">
      ${cartouche(['Réglages', 'Matériel'])}
      <h2>Options</h2>
      <label class="opt">Musique <input type="range" min="0" max="1" step="0.05" value="${s.music}" data-setting="music"></label>
      <label class="opt">Effets <input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-setting="sfx"></label>
      <label class="opt check"><input type="checkbox" ${s.vibration ? 'checked' : ''} data-setting="vibration"> Vibrations</label>
      <label class="opt check"><input type="checkbox" ${s.reducedMotion ? 'checked' : ''} data-setting="reducedMotion"> Animations réduites</label>
      <button class="btn primary" data-action="back">Retour</button>
      <button class="btn ghost danger-text" data-action="reset-save">Effacer la progression</button>
    </div>
  </section>`;
}
