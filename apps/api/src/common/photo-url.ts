/** Adresse de la photo d'un compte (null sans photo) ; elle change avec la photo, pour les caches. */
export const photoUrlSql = (userId: string) =>
  `(SELECT '/users/' || ph.user_id || '/photo?v=' || left(ph.sha256, 12) FROM user_photos ph WHERE ph.user_id = ${userId} AND ph.removed_at IS NULL)`;
