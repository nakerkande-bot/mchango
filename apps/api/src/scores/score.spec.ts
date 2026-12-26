import { describe, expect, it } from 'vitest';
import { scoreOf } from './score.js';

const counts = (onTime: number, late = 0, missed = 0, rejected = 0) => ({ onTime, late, missed, rejected });

describe('score (spec/scores.md)', () => {
  it('moins de 3 cotisations : pas de score', () => {
    expect(scoreOf(counts(0))).toEqual({ score: null, level: null });
    expect(scoreOf(counts(1, 0, 1))).toEqual({ score: null, level: null });
    expect(scoreOf(counts(3))).toEqual({ score: 100, level: 'excellent' });
  });

  it('à temps 100, en retard 50, manquée ou rejetée 0', () => {
    expect(scoreOf(counts(0, 4)).score).toBe(50);
    expect(scoreOf(counts(2, 0, 1)).score).toBe(67);
    expect(scoreOf(counts(2, 0, 0, 1)).score).toBe(67);
    expect(scoreOf(counts(0, 0, 3)).score).toBe(0);
  });

  it('bornes des niveaux', () => {
    const level = (onTime: number, missed: number) => scoreOf(counts(onTime, 0, missed)).level;
    expect([level(90, 10), level(89, 11), level(75, 25), level(74, 26), level(50, 50), level(49, 51)]).toEqual([
      'excellent', 'good', 'good', 'fair', 'fair', 'low',
    ]);
  });
});
