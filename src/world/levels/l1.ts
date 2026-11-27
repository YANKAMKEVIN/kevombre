import type { LevelDef } from '../types';

export const level1: LevelDef = {
  id: 'galerie',
  name: 'La Galerie endormie',
  subtitle: 'Musée Vermeil, minuit',
  brief: [
    'Restez dans l’ombre : la lumière vous trahit.',
    'Avancez doucement (joystick léger ou touche C) pour rester silencieux.',
    'Volez l’Opale bleue, puis filez par la sortie à l’est.',
  ],
  map: [
    '##############################',
    '#S....#.........#............#',
    '#.....#....0....#......$.....#',
    '#.....D.........D............#',
    '#.....#.........#............#',
    '###D###....c....####D#########',
    '#.....#.........#............#',
    '#.$...#....c....#.....0......#',
    '#.....#.........#............#',
    '#.....######D####............#',
    '#...........,,,,,,,..........#',
    '#.....0.....,,,*,,,.......0..#',
    '#...........,,,,,,,..........E',
    '##############################',
  ],
  guards: [
    {
      patrol: [
        [2, 11],
        [26, 11],
      ],
      wait: 1.6,
      lookAround: true,
    },
    {
      patrol: [
        [8, 2],
        [14, 2],
        [14, 7],
        [8, 7],
      ],
      wait: 0.8,
    },
  ],
  gadgets: { pebbles: 2, smoke: 0 },
  parTime: 70,
  hue: 220,
};
