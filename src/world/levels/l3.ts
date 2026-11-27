import type { LevelDef } from '../types';

export const level3: LevelDef = {
  id: 'jardin',
  name: 'Le Jardin d’hiver',
  subtitle: 'Serres de la comtesse Orvalle',
  brief: [
    'Le gravier crisse : même à pas de loup, il fait du bruit.',
    'Lancez un caillou (touche Q ou bouton) pour attirer un garde ailleurs.',
    'Le tapis de mousse, lui, étouffe vos pas.',
  ],
  map: [
    '##################################',
    '#S..#:::::::::::::::::::::::#....#',
    '#...#:::::o:::::::::::o:::::#.$..#',
    '#...D:::::::::::0:::::::::::D....#',
    '#...#::,,,,,,,,,,,,,,,,,,,::#....#',
    '##D##::,,,,,,,,,,,,,,,,,,,::###D##',
    '#...#::,,c,,,,,,,,,,,,,c,,::#....#',
    '#.$.#::,,,,,,,,,*,,,,,,,,,::#....#',
    '#...#::,,c,,,,,,,,,,,,,c,,::#..0.#',
    '#...#::,,,,,,,,,,,,,,,,,,,::#....#',
    '#...D::,,,,,,,,,,,,,,,,,,,::D....#',
    '#...#:::::::::::0:::::::::::#....#',
    '#.0.#:::::o:::::::::::o:::::#...E#',
    '##################################',
  ],
  guards: [
    {
      patrol: [
        [6, 2],
        [27, 2],
        [27, 11],
        [6, 11],
      ],
      wait: 0.5,
    },
    {
      patrol: [
        [16, 4],
        [16, 10],
      ],
      wait: 2.2,
      lookAround: true,
    },
    {
      patrol: [
        [30, 4],
        [30, 10],
      ],
      wait: 1.5,
      lookAround: true,
    },
  ],
  gadgets: { pebbles: 4, smoke: 0 },
  parTime: 120,
  hue: 160,
};
