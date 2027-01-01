-- Remise du président au bénéficiaire : reçu numéroté, et litige visible de l'équipe (spec/president-collecteur.md)
-- PostgreSQL 15+ — après 036. 036 et 037 partent ensemble : aucune remise n'existe encore.

-- Même séquence que les cotisations : un numéro de reçu ne désigne qu'un seul reçu
ALTER TABLE remittances
    ADD COLUMN receipt_number BIGINT UNIQUE,
    ADD CONSTRAINT remittances_receipt_when_confirmed
        CHECK (receipt_number IS NULL OR status = 'confirmed');

-- Un litige porte sur une cotisation ou sur une remise. Une remise ne se rejette pas :
-- seul le « J'ai reçu » du bénéficiaire termine son litige.
ALTER TABLE disputes
    ALTER COLUMN contribution_id DROP NOT NULL,
    ADD COLUMN remittance_id UUID UNIQUE REFERENCES remittances(id),
    ADD CONSTRAINT disputes_one_payment CHECK (num_nonnulls(contribution_id, remittance_id) = 1),
    ADD CONSTRAINT disputes_remittance_not_rejected
        CHECK (remittance_id IS NULL OR status <> 'resolved_rejected');

-- Reprend 024 à l'identique ; ajoute le litige d'une remise, dans la chaîne commune de la tontine
CREATE OR REPLACE FUNCTION audit_business_change() RETURNS TRIGGER
SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_actor_type TEXT := nullif(current_setting('mchango.actor_type', true), '');
    v_actor_id   TEXT := nullif(current_setting('mchango.actor_id', true), '');
    v_device_id  TEXT := nullif(current_setting('mchango.device_id', true), '');
    v_row        JSONB := to_jsonb(NEW);   -- accès générique : les colonnes varient selon la table
    v_group_id   UUID;
    v_chain      TEXT;
BEGIN
    IF v_actor_type IS NULL OR (v_actor_type <> 'system' AND v_actor_id IS NULL) THEN
        RAISE EXCEPTION 'auteur non déclaré (SET LOCAL mchango.actor_type / mchango.actor_id)';
    END IF;

    IF TG_TABLE_NAME = 'groups' THEN
        v_group_id := (v_row ->> 'id')::uuid;
    ELSIF TG_TABLE_NAME = 'disputes' AND v_row ->> 'remittance_id' IS NOT NULL THEN
        SELECT group_id INTO v_group_id
        FROM remittances WHERE id = (v_row ->> 'remittance_id')::uuid;
    ELSIF TG_TABLE_NAME IN ('confirmations', 'disputes') THEN
        SELECT group_id INTO v_group_id
        FROM contributions WHERE id = (v_row ->> 'contribution_id')::uuid;
        v_chain := audit_slot_chain((v_row ->> 'contribution_id')::uuid);
    ELSE
        v_group_id := (v_row ->> 'group_id')::uuid;
        IF TG_TABLE_NAME = 'contributions' THEN
            v_chain := audit_slot_chain((v_row ->> 'id')::uuid);
        END IF;
    END IF;

    INSERT INTO audit_log (chain_id, group_id, actor_type, actor_id, device_id, action, payload)
    VALUES (v_chain, v_group_id, v_actor_type, v_actor_id::uuid, v_device_id::uuid,
            TG_TABLE_NAME || '.' || lower(TG_OP), v_row::text);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
