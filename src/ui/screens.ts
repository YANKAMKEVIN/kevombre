import type { HeistResult } from '../sim/score';
import type { SaveStore } from '../save/save';
import type { LevelDef } from '../world/types';
import { escapeHtml, formatTime, ROMAN, stars } from './format';

/** Illustration servie depuis `public/art/` (fond CSS : si le fichier manque, le dégradé reste). */
export function artUrl(id: string): string {
  return `art/${id.replace(/[^a-z0-9-]/g, '')}.webp`;
}
function artStyle(id: string): string {
  // Résolu contre le document : une URL relative dans une variable CSS le serait contre la feuille de style.
  const url = typeof document === 'undefined' ? artUrl(id) : new URL(artUrl(id), document.baseURI).href;
  return `style="--art:url('${url}')"`;
}

/** Gabarits des écrans (DOM). Les boutons portent `data-action` ; l'app délègue les clics. */
export function titleScreen(canContinue: boolean): string {
  return `
  <section class="screen title-screen has-art" data-screen="title" ${artStyle('titre')}>
    <div class="logo-wrap">
      <div class="logo-orn">✦ ━━━━ ✦</div>
      <h1 class="logo">PÉN<span>OMBRE</span></h1>
      <p class="tagline">Cambriolages au clair de lune</p>
    </div>
    <nav class="menu">
      <button class="btn primary" data-action="play" data-testid="play">${canContinue ? 'Continuer' : 'Jouer'}</button>
      <button class="btn" data-action="levels" data-testid="levels">Les casses</button>
      <button class="btn ghost" data-action="options">Options</button>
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
    <header class="screen-head">
      <button class="btn small ghost" data-action="title">‹ Retour</button>
      <h2>Les casses</h2>
      <span class="total">★ ${total}/${levels.length * 3}</span>
    </header>
    ${notice ? `<p class="notice" role="alert" data-testid="notice">${escapeHtml(notice)}</p>` : ''}
    <div class="cards">${cards}</div>
    <div class="row replay-row">
      <button class="btn small ghost" data-action="import-replay" data-testid="import-replay">Regarder un rejeu</button>
    </div>
  </section>`;
}

export function briefScreen(level: LevelDef, index: number): string {
  return `
  <section class="screen brief-screen" data-screen="brief">
    <div class="panel with-art">
      <div class="panel-art" ${artStyle(level.id)}></div>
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
        <button class="btn primary" data-action="start" data-testid="start">Commencer</button>
      </div>
    </div>
  </section>`;
}

export function pauseScreen(): string {
  return `
  <section class="screen pause-screen" data-screen="pause">
    <div class="panel narrow">
      <h2>Pause</h2>
      <button class="btn primary" data-action="resume" data-testid="resume">Reprendre</button>
      <button class="btn" data-action="restart">Recommencer</button>
      <button class="btn" data-action="options">Options</button>
      <button class="btn ghost" data-action="levels">Quitter le casse</button>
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

export function caughtScreen(replay: ReplayInfo = NO_REPLAY): string {
  return `
  <section class="screen caught-screen" data-screen="caught">
    <div class="panel narrow danger">
      <div class="portrait" ${artStyle('garde')}></div>
      <h2>Pris la main dans le sac</h2>
      <p class="sub">Un garde vous a attrapé. L’ombre ne pardonne pas l’impatience.</p>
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
): string {
  return `
  <section class="screen result-screen" data-screen="result">
    <div class="panel with-portrait">
      <div class="portrait side" ${artStyle('ombre')}></div>
      <div class="res-col">
      <div class="panel-num">Évasion réussie</div>
      <h2>${escapeHtml(level.name)}</h2>
      <div class="big-stars" data-stars="${r.stars}">${stars(r.stars)}</div>
      <div class="rank">Rang : <strong>${escapeHtml(r.rank)}</strong></div>
      <dl class="stats">
        <div><dt>Temps</dt><dd>${formatTime(r.time)}${newRecord ? ' <em>record</em>' : ''}</dd></div>
        <div><dt>Butin</dt><dd>${r.loot}/${r.lootTotal}</dd></div>
        <div><dt>Alarmes</dt><dd>${r.alarms}</dd></div>
        <div><dt>Gardes neutralisés</dt><dd>${r.takedowns}</dd></div>
      </dl>
      </div>
      <div class="res-col">
      <ul class="goals">
        <li class="ok">✓ S’évader avec la pièce maîtresse</li>
        <li class="${r.allLoot ? 'ok' : ''}">${r.allLoot ? '✓' : '✗'} Rafler tout le butin</li>
        <li class="${r.ghost ? 'ok' : ''}">${r.ghost ? '✓' : '✗'} Aucune alarme</li>
      </ul>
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
  <section class="screen finale-screen has-art" data-screen="finale" ${artStyle('fin')}>
    <div class="panel">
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
