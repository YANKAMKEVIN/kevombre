import type { LevelDef } from '../types';

export const level6: LevelDef = {
  id: 'opale',
  name: 'Le Cœur d’opale',
  subtitle: 'Observatoire Nocturne, toit de la ville',
  brief: [
    'Le dernier coup : gardes, caméras, gravier et grilles.',
    'Éteignez, distrayez, contournez. Chaque outil compte.',
    'Le Cœur d’opale repose sous la coupole. Bonne chance, Ombre.',
  ],
  map: [
    '######################################',
    '#S...#::::::::::::#,,,,,,,,,,,#......#',
    '#....#::::0:::::::D,,,,,1,,,,,L..$...#',
    '#....D::::::::::::#,,,,,,,,,,,#......#',
    '#..0.#::::::::::::#,,,c,,,c,,,#...0..#',
    '##D###::::::::::::#,,,,,,,,,,,###D####',
    '#....#######D######,,,,,1,,,,,#......#',
    '#.$..#............#,,,,,,,,,,,#......#',
    '#....#.....o......####D########......#',
    '#....D............#.........#........#',
    '#....#......0.....#....*....L....$...#',
    '#.0..#.....o......D.........#........#',
    '#....#............#....2....#.......E#',
    '######################################',
  ],
  guards: [
    {
      patrol: [
        [7, 2],
        [16, 2],
        [16, 4],
        [7, 4],
      ],
      wait: 0.6,
    },
    {
      patrol: [
        [20, 2],
        [29, 2],
        [29, 7],
        [20, 7],
      ],
      wait: 0.5,
    },
    {
      patrol: [
        [7, 9],
        [16, 9],
        [16, 12],
        [7, 12],
      ],
      wait: 1.0,
      lookAround: true,
    },
    {
      patrol: [
        [20, 9],
        [27, 9],
        [27, 12],
        [20, 12],
      ],
      wait: 1.2,
      lookAround: true,
    },
    {
      patrol: [
        [32, 7],
        [36, 7],
      ],
      wait: 1.6,
      lookAround: true,
    },
  ],
  cameras: [
    { at: [20, 9], angle: 45, sweep: 90, period: 6.5 },
    { at: [36, 6], angle: 135, sweep: 80, period: 6 },
  ],
  switches: [
    { at: [17, 7], group: 1 },
    { at: [20, 11], group: 2 },
  ],
  gadgets: { pebbles: 5, smoke: 2 },
  parTime: 180,
  hue: 260,
};
