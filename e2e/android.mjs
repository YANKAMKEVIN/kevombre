/**
 * Parcours complet de l'appli Android de Pénombre sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, polices embarquées, pont natif, options,
 * carte des casses, briefing, premier casse (joystick et caillou au doigt), bouton retour (options,
 * carte, briefing, casse, pause, titre), arrière-plan (pause au retour), paysage, cadence, sortie.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import {
  back,
  check,
  diag,
  finish,
  homeAndBack,
  inForeground,
  launch,
  measureFps,
  MIN_FPS,
  rotate,
  screenPoint,
  sh,
  shot,
  sleep,
  tapOn,
  until,
  VERSION,
} from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const T = (id) => `[data-testid="${id}"]`;
const joueur = (page) => page.evaluate(() => window.__kev.player());

// Prédicats exécutés dans la page : ils ne dépendent que de leur argument.
/** Écran `nom` de l'appli. */
const ecran = (nom) => window.__kev.state() === nom;

/** Toucher, puis attente du résultat ; sur l'émulateur lent un toucher se perd parfois : on réessaie. */
async function toucherVers(page, sel, libelle, fn, arg = null) {
  for (let essai = 1; essai <= 3; essai++) {
    if (sel.startsWith('text=') || (await page.evaluate((s) => !!document.querySelector(s), sel))) await tapOn(page, sel);
    if (
      await page.waitForFunction(fn, arg, { timeout: 8000 }).then(
        () => true,
        () => false,
      )
    )
      return check(true, libelle);
    console.log(`      essai ${essai} : ${libelle} pas encore là`);
  }
  await diag(libelle);
  return check(false, libelle);
}

/** Bouton retour, puis attente de l'état attendu. */
async function retourVers(page, libelle, fn, arg = null) {
  await back();
  if (await until(page, libelle, fn, 8000, arg)) check(true, libelle);
  else await diag(libelle);
}

// Journal d'Android en continu dans un fichier : il reste lisible même si l'émulateur s'arrête net.
mkdirSync('e2e/out', { recursive: true });
const journal = createWriteStream('e2e/out/logcat-continu.txt');
const logcat = spawn('adb', ['logcat', '-v', 'time'], { stdio: ['ignore', 'pipe', 'ignore'] });
logcat.stdout.pipe(journal);
const finJournal = () => {
  logcat.kill();
  const lignes = readFileSync('e2e/out/logcat-continu.txt', 'utf8').split('\n');
  const utiles = lignes.filter((l) =>
    /chromium|WebView|renderer|lowmem|lmkd|kill|crash|SIGSEGV|OOM|ActivityManager|Capacitor|AndroidRuntime|DEBUG|libc|GL/i.test(
      l,
    ),
  );
  console.log(
    `      journal continu (${lignes.length} lignes), dernières lignes utiles :\n${utiles
      .slice(-60)
      .map((l) => '      | ' + l.trim())
      .join('\n')}`,
  );
};

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  await until(
    page,
    'le jeu démarre',
    () => window.__kev?.state() === 'title' && !!document.querySelector('[data-testid="play"]'),
    120000,
  );
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Charge les polices depuis les fichiers de l'appli (elles ne sont lues qu'à leur premier usage).
  await page
    .evaluate(() =>
      Promise.all(['400 20px "Major Mono Display"', '600 20px Manrope'].map((f) => document.fonts.load(f))).then(
        () => document.fonts.ready,
      ),
    )
    .catch(() => {});
  check(
    await page.evaluate(() =>
      ['Major Mono Display', 'Manrope'].every((n) =>
        [...document.fonts].some((f) => f.family.replace(/"/g, '') === n && f.status === 'loaded'),
      ),
    ),
    'polices embarquées chargées (hors ligne)',
  );
  check(
    await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')),
    'pont natif Capacitor actif',
  );
  check(
    (await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVOMBRE natif prêt v${VERSION}`),
    `plugin App branché (journal : « natif prêt v${VERSION} »)`,
  );
  check(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'portrait : aucun débordement horizontal',
  );
  await shot('1-titre');

  // Options au doigt ; le retour ramène au titre.
  await toucherVers(page, 'text=Options', 'options au toucher', ecran, 'options');
  await retourVers(page, 'retour depuis les options : titre', ecran, 'title');

  // Carte des casses ; le retour ramène au titre.
  await toucherVers(page, T('levels'), 'carte des casses au toucher', ecran, 'levels');
  await shot('2-carte');
  await retourVers(page, 'retour sur la carte : titre', ecran, 'title');
  await toucherVers(page, T('levels'), 'de nouveau sur la carte', ecran, 'levels');

  // Briefing du premier casse ; le retour ramène à la carte.
  await toucherVers(page, T('level-0'), 'briefing du premier casse', ecran, 'brief');
  await retourVers(page, 'retour sur le briefing : carte', ecran, 'levels');
  await toucherVers(page, T('level-0'), 'de nouveau le briefing', ecran, 'brief');
  await toucherVers(page, T('start'), 'casse commencé au doigt', ecran, 'playing');
  const pointeur = await page.evaluate(() => ({
    coarse: matchMedia('(pointer: coarse)').matches,
    anyCoarse: matchMedia('(any-pointer: coarse)').matches,
    touchPoints: navigator.maxTouchPoints,
  }));
  console.log(`      pointeur : ${JSON.stringify(pointeur)}`);
  check(
    await page.evaluate(() => {
      const z = document.querySelector('.stick-zone');
      return !!z && z.getClientRects().length > 0;
    }),
    'commandes tactiles affichées (joystick et boutons)',
  );
  await sleep(1500);
  await shot('3-casse');

  // Joystick : le doigt posé puis poussé déplace l'Ombre (positions en tuiles ; un mur peut
  // l'arrêter, d'où plusieurs directions).
  const z = await page.evaluate(() => {
    const b = document.querySelector('.stick-zone').getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height * 0.7 };
  });
  let d = 0;
  for (let essai = 1; essai <= 3 && d < 1.5; essai++) {
    const p0 = await joueur(page);
    const dir = essai % 2 ? -1 : 1;
    const a = await screenPoint(page, z.x, z.y);
    const b = await screenPoint(page, z.x + dir * 30, z.y - 50);
    // Doigt posé, poussé puis tenu (input swipe relâche trop tôt sur l'émulateur lent) ;
    // la position est lue avant de lever le doigt.
    await sh(`input motionevent DOWN ${a.x} ${a.y}`);
    for (let i = 1; i <= 5; i++) {
      await sh(`input motionevent MOVE ${Math.round(a.x + ((b.x - a.x) * i) / 5)} ${Math.round(a.y + ((b.y - a.y) * i) / 5)}`);
      await sleep(80);
    }
    await sleep(3000);
    const p1 = await joueur(page);
    await sh(`input motionevent UP ${b.x} ${b.y}`);
    d = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    console.log(`      essai ${essai} : déplacement ${d.toFixed(1)}`);
  }
  if (!check(d >= 1.5, `joystick tactile : l'Ombre se déplace de ${d.toFixed(1)} tuiles`)) await diag('joystick');

  // Caillou : le bouton ●, puis un toucher sur la cible.
  const cailloux = (await page.evaluate(() => window.__kev.gadgets())).pebbles;
  if (cailloux > 0) {
    let lance = false;
    for (let essai = 1; essai <= 3 && !lance; essai++) {
      await tapOn(page, T('btn-pebble'));
      await sleep(600);
      const c = await page.evaluate(() => ({ x: innerWidth * 0.72, y: innerHeight * 0.35 }));
      const e = await screenPoint(page, c.x, c.y);
      await sh(`input tap ${e.x} ${e.y}`);
      lance = await until(page, 'caillou lancé', (n) => window.__kev.gadgets().pebbles < n, 4000, cailloux);
    }
    if (!check(lance, `caillou lancé au doigt (${cailloux} → ${(await page.evaluate(() => window.__kev.gadgets())).pebbles})`))
      await diag('caillou');
  } else check(true, 'pas de caillou dans ce casse');

  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en casse : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur)`);

  // Bouton retour en casse : pause ; une deuxième fois : le casse reprend.
  await retourVers(page, "retour en casse : pause (l'appli ne se ferme pas)", ecran, 'paused');
  await shot('4-pause');
  await retourVers(page, 'retour sur la pause : le casse reprend', ecran, 'playing');

  // Arrière-plan (bouton accueil) : le casse attend en pause au retour.
  await homeAndBack();
  await sleep(1500);
  const etat = await page.evaluate(() => window.__kev.state());
  if (!check(etat === 'paused', `après un passage en arrière-plan : casse en pause (${etat})`)) await diag('après accueil');
  if (etat !== 'paused') await back();

  // Paysage (téléphone tenu à l'horizontale), en pause : menu entier à l'écran.
  await rotate(page, 1);
  const land = await page.evaluate(() => {
    const inside = (el) => {
      const b = el?.getBoundingClientRect();
      return !!b && b.width > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1;
    };
    const btns = [...document.querySelectorAll('.ui button')];
    return {
      w: innerWidth,
      h: innerHeight,
      landscape: innerWidth > innerHeight,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      menu: btns.length === 4 && btns.every(inside),
    };
  });
  check(land.landscape && !land.overflow && land.menu, `paysage : menu de pause entier à l'écran (${JSON.stringify(land)})`);
  await shot('5-paysage');
  await rotate(page, 0);

  // « Se replier » au doigt : la carte ; retour : le titre ; retour : l'appli se ferme.
  await toucherVers(page, 'text=Se replier', '« Se replier » au doigt : la carte', ecran, 'levels');
  await retourVers(page, 'retour sur la carte : titre', ecran, 'title');
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
  logcat.kill();
} catch (err) {
  error = err;
  finJournal();
}
await finish(error);
