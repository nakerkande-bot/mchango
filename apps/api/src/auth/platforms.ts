/** Type d'appareil : un seul actif par compte et par type (db/029). */
export const PLATFORMS = ['android', 'web'] as const;
export type Platform = (typeof PLATFORMS)[number];
