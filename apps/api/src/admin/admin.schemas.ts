import { z } from 'zod';

/** Corps et paramètres communs à plusieurs contrôleurs du back-office. */
export const Reason = z.object({ reason: z.string().max(500).default('') });
/** Listes paginées par 50 (`page` commence à 1) : voir searchUsers et searchGroups. */
export const Search = z.object({
  q: z.string().max(100).default(''),
  status: z.string().max(20).default(''),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

/** Chaînes du journal : groupe, membre, équipe, système, et l'ancienne « global » (close). */
// Chaînes privées des cotisations (Travailleurs, db/024) : group:<uuid>:slot:<n>:<uuid>
export const CHAIN_ID = /^(global|staff|system|(group|user):[0-9a-f-]{36}|group:[0-9a-f-]{36}:slot:[1-9][0-9]*:[0-9a-f-]{36})$/;
