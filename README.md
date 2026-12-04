# Pénombre

**Cambriolages au clair de lune.** Un jeu d'infiltration en vue de dessus, dans une ville art déco nocturne :
restez dans l'ombre, écoutez les pas des gardes, éteignez les lustres, lancez un caillou pour faire diversion
et volez la pièce maîtresse sans déclencher l'alarme.

Jouable sur ordinateur (clavier + souris) et sur mobile (joystick tactile).

## Appli Android

APK installable (Capacitor), plein écran, en portrait comme en paysage, icône et écran de démarrage tirés du portrait de l’Ombre (masque, écharpe émeraude et opale volée). L’APK se télécharge depuis le téléphone : <https://github.com/yankamkevin/kevombre/releases/latest/download/kevombre.apk> (l’ouvrir, puis autoriser l’installation).

- Bouton retour, comme Échap : en casse il met en pause (dans la pause, il reprend), dans les menus il revient à l’écran précédent ; au titre, il quitte l’appli. Sur les écrans de fin il ne fait rien, pour ne pas perdre le résultat d’un appui réflexe.
- Quand l’appli passe derrière, le casse se met en pause, le son et l’image s’arrêtent.
- Tout est embarqué, polices comprises : l’appli marche hors ligne.

La CI (`.github/workflows/android.yml`) construit l’APK, le fait jouer au doigt sur un émulateur Android (`e2e/android.mjs` : options, carte, briefing, joystick et caillou au doigt, pause, arrière-plan, paysage) puis le publie dans les Releases à chaque fusion. Signature : secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, créés par `bash mobile/creer-cle.sh`.

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevombre` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

## Le jeu

- **6 casses** : la Galerie endormie, l'Hôtel Lumière, le Jardin d'hiver, la Salle des coffres, le Bal masqué, le Cœur d'opale.
- **Lumière** : chaque lampe projette des ombres nettes ; dans le noir, les gardes vous voient beaucoup moins vite.
- **Son** : la course s'entend de loin, le gravier crisse, le tapis étouffe. Les ondes sonores sont affichées.
- **Gardes** : ronde, soupçon (jauge « ? »), enquête, alerte (« ! »), fouille, retour. Les caméras appellent du renfort.
- **Outils** : cailloux (diversion), fumigènes (coupent les lignes de vue), crochetage, interrupteurs, neutralisation de dos.
- **Étoiles** : évasion, tout le butin, aucune alarme. Rangs Apprenti → Spectre.
- **Rejeux** : après chaque casse (réussi ou non), « Exporter le rejeu » télécharge la partie en fichier JSON.
  Sur la carte, « Regarder un rejeu » la rejoue en direct puis vérifie qu'elle est identique au pas près
  (« Rejeu fidèle »). Regarder un rejeu ne modifie jamais la progression.

### Prise en main (version 1.2.0)

- **Accueil à un seul gros bouton** (« Jouer » ou « Continuer », avec le casse proposé), sous le pouce à 75 % de la hauteur
  sur un téléphone debout ; « Les casses » et « Options » passent en boutons discrets.
- **Deux touchers avant de jouer** : « Jouer », puis « Commencer » sur le briefing.
- **Premier geste guidé** : au tout premier casse, une main fantôme montre où poser le pouce (zone du joystick éclairée,
  reste de l'écran assombri) ; au clavier, les touches ZQSD et flèches s'affichent. La main ne prend aucun toucher et
  disparaît au premier pas, pour de bon (drapeau `tutorialDone` dans la sauvegarde v3, migration depuis la v2).
- **Victoire** : un titre qui change d'une évasion à l'autre (8 titres), une phrase qui nomme la performance, les éléments
  qui arrivent en file toutes les 300 ms et la prochaine récompense en dernier ; les boutons sont là tout de suite.
- **Échec** : court, il dit pourquoi (en pleine lumière, en courant, après l'alarme ou de trop près) et rappelle la règle ;
  « Réessayer » relance en un toucher.
- **Couleurs** : une seule couleur d'action (le laiton) ; ✓/✗, étoiles creuses et pastilles signées : jamais la couleur seule.

### Commandes

| Action                                        | Clavier                     | Tactile                                     |
| --------------------------------------------- | --------------------------- | ------------------------------------------- |
| Se déplacer                                   | ZQSD / WASD / flèches       | joystick (léger = discret, à fond = course) |
| Courir / discrétion                           | Maj / C                     | amplitude du joystick                       |
| Action (crocheter, interrupteur, neutraliser) | E ou Espace (maintenu)      | bouton ✋                                   |
| Caillou                                       | clic ou F                   | bouton ●, puis toucher la cible             |
| Fumigène                                      | R                           | bouton ☁                                    |
| Pause                                         | Échap / P                   | ❚❚                                          |
| Menus                                         | Tab, Entrée, Échap (retour) | toucher                                     |

## Technique

- TypeScript strict, Vite, Canvas 2D, WebAudio synthétisé (aucun fichier son).
- Code modulaire : `core/` (maths, RNG, boucle à pas fixe), `world/` (tuiles, niveaux), `sim/` (simulation pure et déterministe),
  `bot/` (IA joueuse), `render/` (décor cuit, lumière, sprites, effets), `ui/`, `input/`, `audio/`, `save/`.
- Simulation déterministe à pas fixe (60 Hz), découplée du rendu.
- Sauvegarde versionnée : enveloppe avec somme de contrôle, migrations, copie de secours, validation stricte.
- Perf mobile : décor pré-cuit, calque d'obscurité à demi-résolution, polygones de lumière mis en cache, DPR plafonné,
  fumée dessinée à partir d'une bouffée cuite une seule fois (aucun dégradé recréé par image).
- Polices embarquées (Cinzel, Manrope, sous-ensemble latin) : le jeu marche hors ligne et s'affiche partout pareil.

### Qualité

```bash
npm ci
npm run check      # types + lint + tests unitaires + build
npm run e2e        # Playwright : desktop + mobile, parcours complet par le bot (PW_PORT=5555 pour changer de port)
```

- **Tests unitaires** (Vitest) : géométrie, A*, lumière et ombres portées, bruit selon la surface et les murs, perception,
  IA des gardes (rondes, enquête, alerte, fouille), caméras, crochetage/interrupteurs/neutralisation, score et rangs,
  sauvegarde (corruption, migration, quarantaine), boucle à pas fixe (onglet caché), budget de performance.
- **Solveur « fantôme »** : pour chaque casse, le bot trouve une partie 3 étoiles sans alarme ni garde en alerte.
- **Rejeu déterministe** (`src/sim/replay.ts`) : les entrées sont enregistrées par plages ; rejouées avec la même graine,
  elles redonnent exactement le même état (empreinte vérifiée).
- **Campagne complète** : un bot d'infiltration (prédiction spatio-temporelle des regards, A*, fuite, diversion) réussit les 6 casses,
  en test unitaire headless et dans le vrai navigateur.
- **E2E mobile** : vrais événements tactiles (joystick, deux doigts, visée par tap), onglet caché, plafond DPR,
  `localStorage` indisponible.
- **Accessibilité** (`e2e/access.spec.ts`) : tout le jeu au clavier (chaque écran s'ouvre sur son bouton principal,
  Échap revient en arrière, focus visible, Tab tourne en boucle dans l'écran sans jamais sortir de la page ni mettre
  la partie en pause), cibles d'au moins 44 px au doigt, écrans qui tiennent sur un téléphone couché (915×412, 667×360
  et 568×320), briefing utilisable sur un petit téléphone (320×568 : « Commencer » reste collé en bas, le texte défile
  derrière), titre et épilogue qui ne glissent pas sous le doigt, et un toucher sur le décor ne gaspille jamais de caillou.
- **Grille « top 10 mobile »** (`e2e/grille.spec.ts`, `tests/guide.test.ts`, `tests/praise.test.ts`, `tests/palette.test.ts`) :
  bouton principal d'au moins 240 × 52 px centré entre 72 et 79 % de la hauteur, deux touchers au plus avant de jouer,
  premier geste en moins de 10 s, main fantôme visible puis disparue (et absente au lancement suivant), contrastes des
  textes d'au moins 4,5:1 (alpha composé), cibles d'au moins 44 px, file de la victoire à 300 ms (sans délai en mouvement
  réduit), et palette simulée en protanopie, deutéranopie et tritanopie (écart ΔE d'au moins 10 entre deux couleurs qui
  portent une règle).
- **Captures de référence** (`e2e/visual.spec.ts`, images dans `e2e/captures/`) : 18 images comparées sur desktop
  et Pixel 7 (dont « Pris la main dans le sac », trois écrans en téléphone couché et le briefing sur 320×568) (tolérance 1 % des pixels), canvas vivant caché. Après un changement visuel voulu :
  `npx playwright test visual --update-snapshots`, puis relire les images avant de les committer.
- **Non vérifié automatiquement** : la fluidité (images par seconde) sur un vrai téléphone. Les tests garantissent
  l'absence d'allocation dans les chemins chauds et le plafond de résolution, pas un nombre d'images par seconde.
- **CI bloquante** : la publication sur GitHub Pages n'a lieu que si tout passe.

## Développement

```bash
npm run dev
```

L'API de test `window.__kev` permet de lancer un casse et d'activer le bot (`__kev.start(0); __kev.bot(true, 8)`).
