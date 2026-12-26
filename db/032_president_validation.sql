-- ============================================================
-- Le président valide chaque paiement, APRÈS le « J'ai reçu » du bénéficiaire (spec/cycles.md).
-- Il s'ajoute au bénéficiaire, il ne le remplace jamais.
-- ============================================================
ALTER TYPE decision_type ADD VALUE IF NOT EXISTS 'validate';

-- Le président doit-il valider cette cotisation ? Non s'il y a déjà sa part : payeur,
-- bénéficiaire, ou témoin désigné (son témoignage est alors exigé de toute façon).
CREATE FUNCTION contribution_needs_president(k contributions) RETURNS boolean AS $$
    SELECT EXISTS (
        SELECT 1 FROM memberships p
        WHERE p.group_id = k.group_id AND p.role = 'president' AND p.status = 'active'
          AND p.id <> k.payer_membership_id
          AND p.id <> k.receiver_membership_id
          AND p.id IS DISTINCT FROM k.witness_membership_id)
$$ LANGUAGE sql STABLE;

-- Reprend 003, avec « validate » : seulement le président, et seulement après le bénéficiaire.
CREATE OR REPLACE FUNCTION confirmations_check_receiver() RETURNS TRIGGER AS $$
DECLARE
    c        contributions%ROWTYPE;
    v_status member_status;
    v_group  UUID;
    v_role   TEXT;
BEGIN
    SELECT * INTO c FROM contributions WHERE id = NEW.contribution_id;
    SELECT status, group_id, role::text INTO v_status, v_group, v_role FROM memberships WHERE id = NEW.confirmed_by;

    IF v_group IS DISTINCT FROM c.group_id OR v_status <> 'active' THEN
        RAISE EXCEPTION 'seul un membre actif du groupe peut répondre à une cotisation';
    END IF;
    IF NEW.decision = 'confirm' AND NEW.confirmed_by <> c.receiver_membership_id THEN
        RAISE EXCEPTION 'seul le receveur de la cotisation peut la confirmer';
    END IF;
    IF NEW.decision = 'witness'
       AND (c.method <> 'cash' OR NEW.confirmed_by IS DISTINCT FROM c.witness_membership_id) THEN
        RAISE EXCEPTION 'seul le témoin désigné peut témoigner, et seulement pour du cash';
    END IF;
    IF NEW.decision = 'validate' THEN
        IF v_role <> 'president' OR NOT contribution_needs_president(c) THEN
            RAISE EXCEPTION 'seul le président valide un paiement entre deux autres membres';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM confirmations
                       WHERE contribution_id = c.id AND decision = 'confirm'
                         AND confirmed_by = c.receiver_membership_id) THEN
            RAISE EXCEPTION 'le président valide après la confirmation du receveur';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Reprend 003, avec la validation du président.
CREATE OR REPLACE FUNCTION contributions_check_confirmed() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'confirmed' AND OLD.status IS DISTINCT FROM 'confirmed' THEN
        IF NOT EXISTS (SELECT 1 FROM confirmations
                       WHERE contribution_id = NEW.id AND decision = 'confirm'
                         AND confirmed_by = NEW.receiver_membership_id) THEN
            RAISE EXCEPTION 'cotisation non confirmée par son receveur';
        END IF;
        IF NEW.method = 'cash' AND NOT EXISTS (
               SELECT 1 FROM confirmations
               WHERE contribution_id = NEW.id AND decision = 'witness'
                 AND confirmed_by = NEW.witness_membership_id) THEN
            RAISE EXCEPTION 'cotisation en espèces sans confirmation du témoin';
        END IF;
        IF contribution_needs_president(NEW) AND NOT EXISTS (
               SELECT 1 FROM confirmations
               WHERE contribution_id = NEW.id AND decision = 'validate') THEN
            RAISE EXCEPTION 'cotisation non validée par le président';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
