-- ============================================================
-- Le président supprime sa tontine tant que personne n'y a déclaré de paiement (spec/suppression.md).
-- Rien n'est effacé de la base : la tontine change de statut et disparaît de l'app des membres.
-- ============================================================
ALTER TYPE group_status ADD VALUE 'deleted';
