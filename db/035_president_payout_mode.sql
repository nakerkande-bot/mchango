-- ============================================================
-- Nouvelle façon de payer : le président collecte (spec/president-collecteur.md).
-- Seule dans son fichier : PostgreSQL n'accepte pas d'utiliser une valeur d'énumération dans la
-- transaction qui l'ajoute. Les règles sont dans 036.
-- ============================================================
ALTER TYPE payout_mode_type ADD VALUE IF NOT EXISTS 'president';
