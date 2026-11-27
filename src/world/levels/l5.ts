import type { LevelDef } from '../types';

export const level5: LevelDef = {
  id: 'bal',
  name: 'Le Bal masqué',
  subtitle: 'Palais Sérénade, nuit de gala',
  brief: [
    'Beaucoup de monde ce soir : le fumigène coupe toutes les lignes de vue.',
    'Pendant une alarme, les gardes sont plus rapides et plus attentifs.',
    'Trois étoiles = aucune alarme. Prenez votre temps.',
  ],
  map: [
    '####################################',
    '#S....#,,,,,,,,,,,,,,,,,,,,,#......#',
    '#.....#,,,,,,,,,,1,,,,,,,,,,#..$...#',
    '#.....D,,,o,,,,,,,,,,,,,o,,,D......#',
    '#..0..#,,,,,,,,,,,,,,,,,,,,,#......#',
    '###D###,,,,,,,,,,,,,,,,,,,,,###D####',
    '#.....#,,,,,,,,,,1,,,,,,,,,,#......#',
    '#.$...#,,,o,,,,,,,,,,,,,o,,,#......#',
    '#.....D,,,,,,,,,,,,,,,,,,,,,D..0...#',
    '#.....#,,,,,,,,,,,,,,,,,,,,,#......#',
    '###D######D######D######D######D####',
    '#.....#.......#.......#.......#....#',
    '#..0..#...$...#...*...#.......#....#',
    '#.....D.......D.......D...0...D...E#',
    '####################################',
  ],
  guards: [
    {
      patrol: [
        [8, 2],
        [26, 2],
        [26, 9],
        [8, 9],
      ],
      wait: 0.4,
    },
    {
      patrol: [
        [26, 9],
        [8, 9],
        [8, 2],
        [26, 2],
      ],
      wait: 0.4,
    },
    {
      patrol: [
        [17, 4],
        [17, 7],
      ],
      wait: 2,
      lookAround: true,
    },
    {
      patrol: [
        [16, 12],
        [20, 12],
      ],
      wait: 1.6,
      lookAround: true,
    },
    {
      patrol: [
        [32, 2],
        [32, 8],
      ],
      wait: 1.2,
      lookAround: true,
    },
  ],
  switches: [{ at: [5, 1], group: 1 }],
  gadgets: { pebbles: 4, smoke: 2 },
  parTime: 150,
  hue: 300,
};
