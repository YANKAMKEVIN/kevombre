import type { LevelDef } from '../types';

export const level2: LevelDef = {
  id: 'hotel',
  name: 'L’Hôtel Lumière',
  subtitle: 'Grand Hôtel Céladon, 1 h du matin',
  brief: [
    'Les interrupteurs plongent une salle dans le noir.',
    'Un garde dans l’obscurité voit beaucoup moins loin que vous.',
    'Approchez un garde de dos pour le neutraliser (action maintenue).',
  ],
  map: [
    '################################',
    '#S.....#,,,,,,,,,,,,,,#........#',
    '#......#,,,,,,1,,,,,,,#...$....#',
    '#......D,,,,,,,,,,,,,,D........#',
    '#......#,,,c,,,,,,c,,,#........#',
    '#..0...#,,,,,,,,,,,,,,#....0...#',
    '####D###,,,,,,1,,,,,,,####D#####',
    '#......#,,,,,,,,,,,,,,#........#',
    '#......#######D########........#',
    '#......#..............#..$.....#',
    '#..$...D......2.......D........#',
    '#......#..............#........#',
    '#......#..o.......o...#####D####',
    '#......#..............#........#',
    '#......#......2.......#...*....#',
    '#......#..............D........#',
    '#...0..#..............#.......E#',
    '################################',
  ],
  guards: [
    {
      patrol: [
        [9, 2],
        [20, 2],
        [20, 7],
        [9, 7],
      ],
      wait: 0.6,
    },
    {
      patrol: [
        [9, 10],
        [20, 10],
        [20, 15],
        [9, 15],
      ],
      wait: 1.0,
      lookAround: true,
    },
    {
      patrol: [
        [25, 13],
        [30, 13],
        [30, 16],
        [24, 16],
      ],
      wait: 1.4,
      lookAround: true,
    },
  ],
  switches: [
    { at: [6, 1], group: 1 },
    { at: [6, 11], group: 2 },
  ],
  gadgets: { pebbles: 3, smoke: 0 },
  parTime: 110,
  hue: 35,
};
