/**
 * Date d'un tour, en SQL, pour la tontine d'alias `g` : `offset` = numéro du tour - 1.
 * Une seule formule pour les tours créés au démarrage et pour les dates annoncées avant.
 */
export const dueDateSql = (offset: string): string => `CASE WHEN g.payday IS NOT NULL
  -- Travailleurs : le jour de paie de chaque mois, avancé ou reporté s'il est chômé
  THEN payday_due_date(g.start_date, ${offset}, g.payday, g.payday_shift)
  ELSE (g.start_date + CASE g.frequency
     WHEN 'daily'  THEN make_interval(days   => ${offset})
     WHEN 'weekly' THEN make_interval(weeks  => ${offset})
     -- calculé depuis la date de début : 31 jan → 28 fév → 31 mars
     ELSE               make_interval(months => ${offset})
   END)::date
END`;
