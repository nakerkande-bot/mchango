/** Date de la base vers ISO 8601 ; null reste null. */
export const iso = (d: Date | null | undefined) => d?.toISOString() ?? null;
