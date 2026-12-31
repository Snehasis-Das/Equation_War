export const DIFFICULTIES = {
  easy: {
    label: 'Easy',
    blurb: 'Few obstacles, a long aim preview, a labelled grid and a forgetful rival.',
    obstacles: 4,
    steel: 0.04,
    sizeScale: 0.9,
    preview: 0.26, // preview reach around your tank, as a fraction of arena width
    grid: 'grid',
    ai: { samples: 30, pool: 7, sigma: 7, decay: 0.87, floor: 2.4 },
  },
  medium: {
    label: 'Medium',
    blurb: 'A crowded sky, a short aim preview and a rival that learns from misses.',
    obstacles: 7,
    steel: 0.14,
    sizeScale: 1,
    preview: 0.1,
    grid: 'axes',
    ai: { samples: 160, pool: 3, sigma: 4, decay: 0.76, floor: 0.9 },
  },
  hard: {
    label: 'Hard',
    blurb: 'Dense brass and stone, no preview, no grid and a sharp, fast-learning rival.',
    obstacles: 10,
    steel: 0.28,
    sizeScale: 1.05,
    preview: 0,
    grid: 'off',
    ai: { samples: 650, pool: 1, sigma: 2, decay: 0.5, floor: 0.1 },
  },
};

export const TRAIL_SPEEDS = { slow: 0.55, normal: 1, fast: 1.8 };

export const DEFAULT_SETTINGS = {
  sfx: 0.7,
  music: 0.4,
  shake: true,
  particles: 'high',
  grid: 'auto',
  units: 'grid',
  speed: 'normal',
  ghosts: true,
  theme: 'random',
};
