import { DEFAULT_SETTINGS } from './game/config.js';

const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode or full storage: keep playing without saving */
  }
};

const emptyRecord = () => ({ wins: 0, losses: 0, best: null, streak: 0, bestStreak: 0 });
export const emptyRecords = () => ({ easy: emptyRecord(), medium: emptyRecord(), hard: emptyRecord() });

export const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...read('eqwar.settings', {}) });
export const saveSettings = (s) => write('eqwar.settings', s);
export const loadRecords = () => ({ ...emptyRecords(), ...read('eqwar.records', {}) });
export const saveRecords = (r) => write('eqwar.records', r);
export const loadDifficulty = () => {
  const d = read('eqwar.difficulty', 'easy');
  return ['easy', 'medium', 'hard'].includes(d) ? d : 'easy';
};
export const saveDifficulty = (d) => write('eqwar.difficulty', d);

export function addResult(records, difficulty, won, shots) {
  const r = { ...records[difficulty] };
  if (won) {
    r.wins += 1;
    r.streak += 1;
    r.bestStreak = Math.max(r.bestStreak, r.streak);
    r.best = r.best === null ? shots : Math.min(r.best, shots);
  } else {
    r.losses += 1;
    r.streak = 0;
  }
  return { ...records, [difficulty]: r };
}
