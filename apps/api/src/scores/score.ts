/** Règle du score (spec/scores.md) : la même pour un participant et pour une tontine. */
export interface PaymentCounts {
  onTime: number;
  late: number;
  missed: number;
  rejected: number;
}

export type ScoreLevel = 'excellent' | 'good' | 'fair' | 'low';

export interface Score {
  /** 0 à 100, ou null : pas assez de cotisations pour noter. */
  score: number | null;
  level: ScoreLevel | null;
}

/** En dessous, un seul retard marquerait quelqu'un. */
export const MIN_PAYMENTS = 3;

export function scoreOf(c: PaymentCounts): Score {
  const total = c.onTime + c.late + c.missed + c.rejected;
  if (total < MIN_PAYMENTS) return { score: null, level: null };
  const score = Math.round((100 * c.onTime + 50 * c.late) / total);
  return { score, level: score >= 90 ? 'excellent' : score >= 75 ? 'good' : score >= 50 ? 'fair' : 'low' };
}
