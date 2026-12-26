/** Jour (heure de Lubumbashi) d'une colonne horodatée. */
export const DRC_DAY = (col: string) => `(${col} AT TIME ZONE 'Africa/Lubumbashi')::date`;

/** Lignes par page dans les listes. */
export const PAGE = 50;
