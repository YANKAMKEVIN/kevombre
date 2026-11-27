import type { LevelDef } from '../types';

export const level4: LevelDef = {
  id: 'coffres',
  name: 'La Salle des coffres',
  subtitle: 'Banque Aurifère, sous-sol',
  brief: [
    'Les caméras balaient la salle : passez quand leur regard s’éloigne.',
    'Une caméra qui vous repère appelle les deux gardes les plus proches.',
    'Les grilles verrouillées se crochètent (action maintenue, immobile).',
  ],
  map: [
    '################################',
    '#S......#..............#.......#',
    '#.......#.......0......#...$...#',
    '#.......D..............L.......#',
    '#...0...#..c..c..c..c..#.......#',
    '#.......#..............#...0...#',
    '####D####..............###L#####',
    '#.......#......0.......#.......#',
    '#..$....##D##########D##.......#',
    '#.......#..............#...*...#',
    '#.......L..............#.......#',
    '#.......#.....0........#.......#',
    '#...0...#..............L......E#',
    '################################',
  ],
  guards: [
    {
      patrol: [
        [10, 2],
        [21, 2],
        [21, 7],
        [10, 7],
      ],
      wait: 0.7,
    },
    {
      patrol: [
        [10, 10],
        [21, 10],
      ],
      wait: 1.8,
      lookAround: true,
    },
  ],
  cameras: [
    { at: [26, 1], angle: 135, sweep: 80, period: 6 },
    { at: [30, 9], angle: 180, sweep: 90, period: 7 },
  ],
  gadgets: { pebbles: 3, smoke: 1 },
  parTime: 130,
  hue: 200,
};
