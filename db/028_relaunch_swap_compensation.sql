-- ============================================================
-- Relance d'une tontine terminée, et compensation déclarée d'un échange de tour
-- (document de décision V1 : F15 et F11 ; spec/relance.md, spec/swaps.md).
-- Mchango ne touche toujours aucun argent : la compensation est une mention, pas un paiement.
-- ============================================================

-- Nouveau cycle issu d'une tontine terminée. Une tontine ne se relance qu'une fois : le cycle
-- suivant part du dernier.
ALTER TABLE groups ADD COLUMN previous_group_id UUID REFERENCES groups(id);
ALTER TABLE groups ADD CONSTRAINT groups_previous_other CHECK (previous_group_id <> id);
CREATE UNIQUE INDEX uq_groups_previous ON groups (previous_group_id) WHERE previous_group_id IS NOT NULL;

-- Ce que les deux membres ont convenu en échange du tour
ALTER TABLE turn_swaps
    ADD COLUMN compensation_kind VARCHAR(10) NOT NULL DEFAULT 'none'
        CHECK (compensation_kind IN ('none', 'money', 'gift', 'service')),
    ADD COLUMN compensation_note VARCHAR(200),
    -- Une compensation est toujours décrite ; sans compensation, rien à décrire
    ADD CONSTRAINT turn_swaps_compensation CHECK ((compensation_kind = 'none') = (compensation_note IS NULL));

-- La compensation acceptée est celle qui a été proposée : elle ne change plus après la demande
CREATE OR REPLACE FUNCTION turn_swaps_guard() RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status <> 'pending' THEN
        RAISE EXCEPTION 'turn_swaps : une demande décidée ne change plus';
    END IF;
    IF (NEW.group_id, NEW.requester_membership_id, NEW.target_membership_id, NEW.requester_cycle_number,
        NEW.target_cycle_number, NEW.reason, NEW.created_at, NEW.expires_at,
        NEW.compensation_kind, NEW.compensation_note)
       IS DISTINCT FROM
       (OLD.group_id, OLD.requester_membership_id, OLD.target_membership_id, OLD.requester_cycle_number,
        OLD.target_cycle_number, OLD.reason, OLD.created_at, OLD.expires_at,
        OLD.compensation_kind, OLD.compensation_note) THEN
        RAISE EXCEPTION 'turn_swaps : seuls le statut et la date de décision changent';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
