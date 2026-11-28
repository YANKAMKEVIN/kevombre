# Pénombre

**Cambriolages au clair de lune.** Un jeu d'infiltration en vue de dessus, dans une ville art déco nocturne :
restez dans l'ombre, écoutez les pas des gardes, éteignez les lustres, lancez un caillou pour faire diversion
et volez la pièce maîtresse sans déclencher l'alarme.

Jouable sur ordinateur (clavier + souris) et sur mobile (joystick tactile).

## Le jeu

- **6 casses** : la Galerie endormie, l'Hôtel Lumière, le Jardin d'hiver, la Salle des coffres, le Bal masqué, le Cœur d'opale.
- **Lumière** : chaque lampe projette des ombres nettes ; dans le noir, les gardes vous voient beaucoup moins vite.
- **Son** : la course s'entend de loin, le gravier crisse, le tapis étouffe. Les ondes sonores sont affichées.
- **Gardes** : ronde, soupçon (jauge « ? »), enquête, alerte (« ! »), fouille, retour. Les caméras appellent du renfort.
- **Outils** : cailloux (diversion), fumigènes (coupent les lignes de vue), crochetage, interrupteurs, neutralisation de dos.
- **Étoiles** : évasion, tout le butin, aucune alarme. Rangs Apprenti → Spectre.

### Commandes

| Action                                        | Clavier                | Tactile                                     |
| --------------------------------------------- | ---------------------- | ------------------------------------------- |
| Se déplacer                                   | ZQSD / WASD / flèches  | joystick (léger = discret, à fond = course) |
| Courir / discrétion                           | Maj / C                | amplitude du joystick                       |
| Action (crocheter, interrupteur, neutraliser) | E ou Espace (maintenu) | bouton ✋                                   |
| Caillou                                       | clic ou F              | bouton ●, puis toucher la cible             |
| Fumigène                                      | R                      | bouton ☁                                    |
| Pause                                         | Échap / P              | ❚❚                                          |

## Technique

- TypeScript strict, Vite, Canvas 2D, WebAudio synthétisé (aucun fichier son).
- Code modulaire : `core/` (maths, RNG, boucle à pas fixe), `world/` (tuiles, niveaux), `sim/` (simulation pure et déterministe),
  `bot/` (IA joueuse), `render/` (décor cuit, lumière, sprites, effets), `ui/`, `input/`, `audio/`, `save/`.
- Simulation déterministe à pas fixe (60 Hz), découplée du rendu.
- Sauvegarde versionnée : enveloppe avec somme de contrôle, migrations, copie de secours, validation stricte.
- Perf mobile : décor pré-cuit, calque d'obscurité à demi-résolution, polygones de lumière mis en cache, DPR plafonné.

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
- **CI bloquante** : la publication sur GitHub Pages n'a lieu que si tout passe.

## Développement

```bash
npm run dev
```

L'API de test `window.__kev` permet de lancer un casse et d'activer le bot (`__kev.start(0); __kev.bot(true, 8)`).
