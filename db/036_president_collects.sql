-- ============================================================
-- Le président collecte (spec/president-collecteur.md).
-- ============================================================
-- Les membres paient sur un ou deux numéros du président, puis il remet la somme entière à la
-- personne dont c'est le tour, qui confirme. Mchango ne touche jamais cet argent : il enregistre
-- des déclarations et des confirmations. Les tontines en paiement direct ne changent pas.

-- ---------- Qui doit quoi, pour un tour ----------
-- Une seule définition, utilisée par les règles de la base et par l'API.

-- La remise est-elle demandée ? Non en paiement direct, ni au tour du président lui-même.
CREATE FUNCTION needs_remittance(turn cycles) RETURNS boolean AS $$
    SELECT EXISTS (
        SELECT 1 FROM groups g
        JOIN memberships p ON p.group_id = g.id AND p.role = 'president' AND p.status = 'active'
        WHERE g.id = turn.group_id AND g.payout_mode = 'president' AND p.id <> turn.beneficiary_membership_id)
$$ LANGUAGE sql STABLE;

-- Ce membre déclare-t-il une cotisation pour ce tour ? La part du président est dans la remise.
CREATE FUNCTION owes_contribution(member memberships, turn cycles) RETURNS boolean AS $$
    SELECT member.id <> turn.beneficiary_membership_id
       AND NOT (member.role = 'president' AND needs_remittance(turn))
$$ LANGUAGE sql STABLE;

-- Nombre de cotisations attendues pour ce tour
CREATE FUNCTION expected_payers(turn cycles) RETURNS int AS $$
    SELECT (SELECT count(*)::int FROM memberships m WHERE m.group_id = turn.group_id AND m.status = 'active')
           - 1 - needs_remittance(turn)::int
$$ LANGUAGE sql STABLE;

-- À qui les membres paient : le président s'il collecte, sinon le bénéficiaire du tour
CREATE FUNCTION turn_receiver(turn cycles) RETURNS uuid AS $$
    SELECT CASE WHEN needs_remittance(turn)
                THEN (SELECT p.id FROM memberships p
                      WHERE p.group_id = turn.group_id AND p.role = 'president' AND p.status = 'active' LIMIT 1)
                ELSE turn.beneficiary_membership_id END
$$ LANGUAGE sql STABLE;

-- « +243990000067 » → « +24399*****67 » : assez pour reconnaître un numéro, pas pour s'en servir
CREATE FUNCTION mask_phone(phone text) RETURNS text AS $$
    SELECT CASE WHEN length(phone) <= 8 THEN phone
                ELSE left(phone, 6) || repeat('*', length(phone) - 8) || right(phone, 2) END
$$ LANGUAGE sql IMMUTABLE;

-- ---------- Numéros de collecte ----------
CREATE TYPE collection_account_status  AS ENUM ('active', 'removed', 'lost');
CREATE TYPE collection_proposal_status AS ENUM ('pending', 'accepted', 'cancelled');

-- Nouveau numéro proposé après une perte ; il ne sert qu'avec l'accord de la majorité
CREATE TABLE collection_account_proposals (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id    UUID NOT NULL REFERENCES groups(id),
    proposed_by UUID NOT NULL,
    operator    pay_method NOT NULL CHECK (operator <> 'cash'),
    phone       VARCHAR(16) NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
    holder_name VARCHAR(150) NOT NULL CHECK (btrim(holder_name) <> ''),
    status      collection_proposal_status NOT NULL DEFAULT 'pending',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    decided_at  TIMESTAMPTZ,
    UNIQUE (id, group_id),
    FOREIGN KEY (proposed_by, group_id) REFERENCES memberships (id, group_id),
    CHECK ((status = 'pending') = (decided_at IS NULL))
);
-- Une seule proposition à la fois
CREATE UNIQUE INDEX uq_collection_proposal_pending ON collection_account_proposals (group_id) WHERE status = 'pending';

CREATE TABLE collection_account_votes (
    proposal_id   UUID NOT NULL,
    group_id      UUID NOT NULL,
    membership_id UUID NOT NULL,
    accepted      BOOLEAN NOT NULL,
    voted_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_collection_vote PRIMARY KEY (proposal_id, membership_id),
    FOREIGN KEY (proposal_id, group_id)   REFERENCES collection_account_proposals (id, group_id),
    FOREIGN KEY (membership_id, group_id) REFERENCES memberships (id, group_id)
);

CREATE TABLE collection_accounts (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id    UUID NOT NULL REFERENCES groups(id),
    operator    pay_method NOT NULL CHECK (operator <> 'cash'),
    phone       VARCHAR(16) NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
    holder_name VARCHAR(150) NOT NULL CHECK (btrim(holder_name) <> ''),
    status      collection_account_status NOT NULL DEFAULT 'active',
    proposal_id UUID UNIQUE,          -- seulement pour un numéro de remplacement
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    retired_at  TIMESTAMPTZ,
    UNIQUE (id, group_id),
    FOREIGN KEY (proposal_id, group_id) REFERENCES collection_account_proposals (id, group_id),
    CHECK ((status = 'active') = (retired_at IS NULL))
);
CREATE UNIQUE INDEX uq_collection_operator ON collection_accounts (group_id, operator) WHERE status = 'active';
CREATE UNIQUE INDEX uq_collection_phone    ON collection_accounts (group_id, phone)    WHERE status = 'active';

-- Figés au démarrage : sinon, qui prend le compte du président détourne tous les paiements
CREATE FUNCTION collection_accounts_guard() RETURNS TRIGGER AS $$
DECLARE
    v_status group_status;
    v_mode   payout_mode_type;
BEGIN
    SELECT status, payout_mode INTO v_status, v_mode FROM groups WHERE id = NEW.group_id;
    IF TG_OP = 'INSERT' THEN
        IF v_mode <> 'president' THEN
            RAISE EXCEPTION 'numéro de collecte : seulement quand le président collecte';
        END IF;
        IF (SELECT count(*) FROM collection_accounts WHERE group_id = NEW.group_id AND status = 'active') >= 2 THEN
            RAISE EXCEPTION 'deux numéros de collecte au plus';
        END IF;
        IF v_status = 'draft' THEN
            IF NEW.proposal_id IS NOT NULL THEN
                RAISE EXCEPTION 'pas de remplacement avant le démarrage';
            END IF;
        ELSIF NOT EXISTS (
            SELECT 1 FROM collection_account_proposals p
            WHERE p.id = NEW.proposal_id AND p.status = 'accepted'
              AND (p.operator, p.phone, p.holder_name) = (NEW.operator, NEW.phone, NEW.holder_name)) THEN
            RAISE EXCEPTION 'numéros de collecte figés : il faut l''accord de la majorité';
        END IF;
        RETURN NEW;
    END IF;

    IF (NEW.id, NEW.group_id, NEW.operator, NEW.phone, NEW.holder_name, NEW.proposal_id, NEW.created_at)
       IS DISTINCT FROM
       (OLD.id, OLD.group_id, OLD.operator, OLD.phone, OLD.holder_name, OLD.proposal_id, OLD.created_at)
       OR OLD.status <> 'active' THEN
        RAISE EXCEPTION 'un numéro de collecte ne se modifie pas : il se retire';
    END IF;
    IF NEW.status = 'removed' AND v_status <> 'draft' THEN
        RAISE EXCEPTION 'numéros de collecte figés : le groupe a déjà démarré';
    END IF;
    IF NEW.status = 'lost' AND v_status = 'draft' THEN
        RAISE EXCEPTION 'avant le démarrage, un numéro se change, il ne se déclare pas perdu';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_collection_accounts_guard BEFORE INSERT OR UPDATE ON collection_accounts
    FOR EACH ROW EXECUTE FUNCTION collection_accounts_guard();

CREATE FUNCTION collection_proposals_guard() RETURNS TRIGGER AS $$
DECLARE
    v_others INT;
    v_yes    INT;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'pending'
           OR NOT EXISTS (SELECT 1 FROM memberships WHERE id = NEW.proposed_by AND role = 'president' AND status = 'active')
           OR NOT EXISTS (SELECT 1 FROM groups WHERE id = NEW.group_id AND status = 'active' AND payout_mode = 'president') THEN
            RAISE EXCEPTION 'seul le président propose un numéro, dans une tontine en cours qu''il collecte';
        END IF;
        -- Un remplacement par perte, pas plus
        IF (SELECT count(*) FILTER (WHERE status = 'lost') <= count(*) FILTER (WHERE proposal_id IS NOT NULL)
            FROM collection_accounts WHERE group_id = NEW.group_id) THEN
            RAISE EXCEPTION 'pas de nouveau numéro sans numéro perdu';
        END IF;
        RETURN NEW;
    END IF;

    IF (NEW.id, NEW.group_id, NEW.proposed_by, NEW.operator, NEW.phone, NEW.holder_name, NEW.created_at)
       IS DISTINCT FROM
       (OLD.id, OLD.group_id, OLD.proposed_by, OLD.operator, OLD.phone, OLD.holder_name, OLD.created_at)
       OR OLD.status <> 'pending' THEN
        RAISE EXCEPTION 'une proposition ne se modifie pas';
    END IF;
    IF NEW.status = 'accepted' THEN
        SELECT count(*), count(*) FILTER (WHERE v.accepted) INTO v_others, v_yes
        FROM memberships m LEFT JOIN collection_account_votes v ON v.membership_id = m.id AND v.proposal_id = NEW.id
        WHERE m.group_id = NEW.group_id AND m.status = 'active' AND m.role <> 'president';
        IF v_yes * 2 <= v_others THEN
            RAISE EXCEPTION 'il faut l''accord de plus de la moitié des autres membres (% sur %)', v_yes, v_others;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_collection_proposals_guard BEFORE INSERT OR UPDATE ON collection_account_proposals
    FOR EACH ROW EXECUTE FUNCTION collection_proposals_guard();

CREATE FUNCTION collection_votes_guard() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'un vote ne se modifie pas';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM memberships
                   WHERE id = NEW.membership_id AND status = 'active' AND role <> 'president') THEN
        RAISE EXCEPTION 'le président ne vote pas pour son propre numéro';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM collection_account_proposals WHERE id = NEW.proposal_id AND status = 'pending') THEN
        RAISE EXCEPTION 'cette proposition est close';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_collection_votes_guard BEFORE INSERT OR UPDATE ON collection_account_votes
    FOR EACH ROW EXECUTE FUNCTION collection_votes_guard();

-- La façon de payer se choisit avant le démarrage, et il faut un numéro pour démarrer
CREATE FUNCTION groups_check_payout_mode() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.payout_mode IS DISTINCT FROM OLD.payout_mode AND OLD.status <> 'draft' THEN
        RAISE EXCEPTION 'façon de payer figée : le groupe a déjà démarré';
    END IF;
    IF OLD.status = 'draft' AND NEW.status = 'active' AND NEW.payout_mode = 'president'
       AND NOT EXISTS (SELECT 1 FROM collection_accounts WHERE group_id = NEW.id AND status = 'active') THEN
        RAISE EXCEPTION 'pas de démarrage sans numéro de collecte';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_groups_check_payout_mode BEFORE UPDATE OF payout_mode, status ON groups
    FOR EACH ROW EXECUTE FUNCTION groups_check_payout_mode();

-- ---------- Remise au bénéficiaire ----------
-- Pas de « rejetée » : contestée, elle reste ouverte jusqu'au « J'ai reçu » du bénéficiaire.
CREATE TYPE remittance_status AS ENUM ('declared', 'disputed', 'confirmed');

CREATE TABLE remittances (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id               UUID NOT NULL REFERENCES groups(id),
    cycle_id               UUID NOT NULL,
    payer_membership_id    UUID NOT NULL,   -- le président
    receiver_membership_id UUID NOT NULL,   -- le bénéficiaire du tour
    amount_minor           BIGINT NOT NULL CHECK (amount_minor > 0),
    method                 pay_method NOT NULL,
    tx_reference           VARCHAR(100),
    status                 remittance_status NOT NULL DEFAULT 'declared',
    note                   TEXT,
    offline_id             UUID NOT NULL UNIQUE,
    declared_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    decided_at             TIMESTAMPTZ,
    CONSTRAINT uq_remittance_cycle UNIQUE (cycle_id),   -- une seule remise par tour
    FOREIGN KEY (cycle_id, group_id)               REFERENCES cycles (id, group_id),
    FOREIGN KEY (payer_membership_id, group_id)    REFERENCES memberships (id, group_id),
    FOREIGN KEY (receiver_membership_id, group_id) REFERENCES memberships (id, group_id),
    CHECK (payer_membership_id <> receiver_membership_id),
    CHECK ((method = 'cash') = (tx_reference IS NULL)),
    CHECK (tx_reference IS NULL OR tx_reference = upper(btrim(tx_reference))),
    CHECK ((status = 'declared') = (decided_at IS NULL)),
    CHECK (status <> 'disputed' OR btrim(coalesce(note, '')) <> '')
);
CREATE UNIQUE INDEX uq_remittance_txref ON remittances (method, tx_reference) WHERE tx_reference IS NOT NULL;
CREATE INDEX idx_remittances_group    ON remittances (group_id);
CREATE INDEX idx_remittances_payer    ON remittances (payer_membership_id, status);
CREATE INDEX idx_remittances_receiver ON remittances (receiver_membership_id, status);

CREATE FUNCTION remittances_check() RETURNS TRIGGER AS $$
DECLARE
    v_turn     cycles%ROWTYPE;
    v_expected BIGINT;
BEGIN
    SELECT * INTO v_turn FROM cycles WHERE id = NEW.cycle_id;
    IF NEW.status <> 'declared' OR NOT needs_remittance(v_turn) THEN
        RAISE EXCEPTION 'pas de remise pour ce tour';
    END IF;
    IF NEW.payer_membership_id <> turn_receiver(v_turn) OR NEW.receiver_membership_id <> v_turn.beneficiary_membership_id THEN
        RAISE EXCEPTION 'la remise va du président au bénéficiaire du tour';
    END IF;
    IF v_turn.status <> 'open' THEN
        RAISE EXCEPTION 'la remise attend que le tour ait commencé';
    END IF;
    IF (SELECT count(*) FROM contributions WHERE cycle_id = v_turn.id AND status = 'confirmed') < expected_payers(v_turn) THEN
        RAISE EXCEPTION 'la remise attend tous les paiements du tour';
    END IF;
    -- Toutes les cotisations du tour, et la part du président
    SELECT contribution_amount_minor * (expected_payers(v_turn) + 1) INTO v_expected FROM groups WHERE id = NEW.group_id;
    IF NEW.amount_minor <> v_expected THEN
        RAISE EXCEPTION 'montant de la remise : % attendu', v_expected;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_remittances_check BEFORE INSERT ON remittances
    FOR EACH ROW EXECUTE FUNCTION remittances_check();

-- Seul le bénéficiaire répond, pas même l'équipe ; une remise confirmée ne change plus
CREATE FUNCTION remittances_guard() RETURNS TRIGGER AS $$
BEGIN
    IF (NEW.id, NEW.group_id, NEW.cycle_id, NEW.payer_membership_id, NEW.receiver_membership_id, NEW.amount_minor,
        NEW.method, NEW.tx_reference, NEW.offline_id, NEW.declared_at)
       IS DISTINCT FROM
       (OLD.id, OLD.group_id, OLD.cycle_id, OLD.payer_membership_id, OLD.receiver_membership_id, OLD.amount_minor,
        OLD.method, OLD.tx_reference, OLD.offline_id, OLD.declared_at)
       OR OLD.status = 'confirmed' THEN
        RAISE EXCEPTION 'une remise ne se modifie pas : seule la réponse du bénéficiaire change';
    END IF;
    IF current_setting('mchango.actor_type', true) IS DISTINCT FROM 'user'
       OR NOT EXISTS (SELECT 1 FROM memberships m
                      WHERE m.id = NEW.receiver_membership_id
                        AND m.user_id::text = current_setting('mchango.actor_id', true)) THEN
        RAISE EXCEPTION 'seul le bénéficiaire du tour répond à la remise';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_remittances_guard BEFORE UPDATE ON remittances
    FOR EACH ROW EXECUTE FUNCTION remittances_guard();

-- ---------- Cotisations ----------
-- Le numéro du président sur lequel le membre a payé (NULL : espèces, ou paiement direct)
ALTER TABLE contributions
    ADD COLUMN collection_account_id UUID,
    ADD CONSTRAINT contributions_collection_account_same_group
        FOREIGN KEY (collection_account_id, group_id) REFERENCES collection_accounts (id, group_id);

-- Reprend 006 pour le paiement direct ; ajoute le mode où le président collecte.
CREATE OR REPLACE FUNCTION contributions_check_receiver() RETURNS TRIGGER AS $$
DECLARE
    v_mode payout_mode_type;
    v_turn cycles%ROWTYPE;
BEGIN
    SELECT * INTO v_turn FROM cycles WHERE id = NEW.cycle_id;
    SELECT payout_mode INTO v_mode FROM groups WHERE id = v_turn.group_id;
    IF v_mode = 'direct_to_beneficiary' AND NEW.receiver_membership_id <> v_turn.beneficiary_membership_id THEN
        RAISE EXCEPTION 'en mode direct, le receveur est le bénéficiaire du tour';
    END IF;
    IF v_mode <> 'president' THEN
        IF NEW.collection_account_id IS NOT NULL THEN
            RAISE EXCEPTION 'pas de numéro de collecte en paiement direct';
        END IF;
        RETURN NEW;
    END IF;

    IF NEW.receiver_membership_id <> turn_receiver(v_turn) THEN
        RAISE EXCEPTION 'quand le président collecte, il est le receveur';
    END IF;
    IF NEW.payer_membership_id = v_turn.beneficiary_membership_id THEN
        RAISE EXCEPTION 'le bénéficiaire du tour ne cotise pas pour lui-même';
    END IF;
    IF (NEW.method = 'cash') <> (NEW.collection_account_id IS NULL) THEN
        RAISE EXCEPTION 'un paiement mobile money se fait sur un numéro de collecte';
    END IF;
    IF NEW.collection_account_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM collection_accounts a
        JOIN memberships p ON p.id = NEW.receiver_membership_id JOIN users u ON u.id = p.user_id
        WHERE a.id = NEW.collection_account_id AND a.status = 'active' AND a.operator = NEW.method AND NOT u.is_blocked) THEN
        RAISE EXCEPTION 'ce numéro de collecte ne reçoit pas de paiement';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------- Un numéro de transaction ne sert qu'une fois, remises comprises ----------
-- Le verrou couvre deux déclarations au même instant dans deux tables différentes.
CREATE FUNCTION lock_tx_reference(method pay_method, tx text) RETURNS void AS $$
    SELECT pg_advisory_xact_lock(hashtextextended('tx:' || method::text || ':' || tx, 0))
$$ LANGUAGE sql;

CREATE FUNCTION contributions_check_remittance_txref() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.tx_reference IS NULL THEN RETURN NEW; END IF;
    PERFORM lock_tx_reference(NEW.method, NEW.tx_reference);
    IF EXISTS (SELECT 1 FROM remittances r WHERE r.method = NEW.method AND r.tx_reference = NEW.tx_reference)
       OR (NEW.collection_account_id IS NOT NULL AND EXISTS (
               SELECT 1 FROM president_fees f
               WHERE f.method = NEW.method AND f.tx_reference = NEW.tx_reference AND f.status <> 'rejected')) THEN
        RAISE EXCEPTION USING ERRCODE = 'unique_violation', CONSTRAINT = 'uq_contrib_txref',
            MESSAGE = 'numéro de transaction déjà utilisé';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_contributions_remittance_txref BEFORE INSERT ON contributions
    FOR EACH ROW EXECUTE FUNCTION contributions_check_remittance_txref();

CREATE FUNCTION remittances_check_txref() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.tx_reference IS NULL THEN RETURN NEW; END IF;
    PERFORM lock_tx_reference(NEW.method, NEW.tx_reference);
    IF EXISTS (SELECT 1 FROM contributions k
               WHERE k.method = NEW.method AND k.tx_reference = NEW.tx_reference AND k.status <> 'rejected')
       OR EXISTS (SELECT 1 FROM president_fees f
                  WHERE f.method = NEW.method AND f.tx_reference = NEW.tx_reference AND f.status <> 'rejected') THEN
        RAISE EXCEPTION USING ERRCODE = 'unique_violation', CONSTRAINT = 'uq_remittance_txref',
            MESSAGE = 'numéro de transaction déjà utilisé';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_remittances_txref BEFORE INSERT ON remittances
    FOR EACH ROW EXECUTE FUNCTION remittances_check_txref();

CREATE FUNCTION president_fees_check_remittance_txref() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.tx_reference IS NULL THEN RETURN NEW; END IF;
    PERFORM lock_tx_reference(NEW.method, NEW.tx_reference);
    IF EXISTS (SELECT 1 FROM remittances r WHERE r.method = NEW.method AND r.tx_reference = NEW.tx_reference) THEN
        RAISE EXCEPTION USING ERRCODE = 'unique_violation', CONSTRAINT = 'uq_president_fee_txref',
            MESSAGE = 'numéro de transaction déjà utilisé';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_president_fees_remittance_txref BEFORE INSERT ON president_fees
    FOR EACH ROW EXECUTE FUNCTION president_fees_check_remittance_txref();

-- ---------- Tours ----------
-- Quand le tour a commencé : la remise n'est « en retard » que 48 h après (NULL pour les tours plus anciens)
ALTER TABLE cycles ADD COLUMN opened_at TIMESTAMPTZ;

CREATE FUNCTION cycles_check_remittance() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'open' AND (TG_OP = 'INSERT' OR OLD.status <> 'open') THEN
        NEW.opened_at := now();
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF NEW.status = 'completed' AND OLD.status <> 'completed' AND needs_remittance(NEW)
           AND NOT EXISTS (SELECT 1 FROM remittances r WHERE r.cycle_id = NEW.id AND r.status = 'confirmed') THEN
            RAISE EXCEPTION 'le tour se termine quand le bénéficiaire confirme la remise';
        END IF;
        IF NEW.beneficiary_membership_id <> OLD.beneficiary_membership_id
           AND EXISTS (SELECT 1 FROM remittances r WHERE r.cycle_id = NEW.id) THEN
            RAISE EXCEPTION 'la somme de ce tour est déjà remise : le bénéficiaire ne change plus';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_cycles_check_remittance BEFORE INSERT OR UPDATE ON cycles
    FOR EACH ROW EXECUTE FUNCTION cycles_check_remittance();

-- ---------- Journal ----------
-- Comme audit_business_change, mais le numéro de téléphone y est masqué : tout le groupe lit ce journal.
CREATE FUNCTION audit_masked_change() RETURNS TRIGGER
SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_actor_type TEXT := nullif(current_setting('mchango.actor_type', true), '');
    v_actor_id   TEXT := nullif(current_setting('mchango.actor_id', true), '');
    v_device_id  TEXT := nullif(current_setting('mchango.device_id', true), '');
BEGIN
    IF v_actor_type IS NULL OR (v_actor_type <> 'system' AND v_actor_id IS NULL) THEN
        RAISE EXCEPTION 'auteur non déclaré (SET LOCAL mchango.actor_type / mchango.actor_id)';
    END IF;
    INSERT INTO audit_log (group_id, actor_type, actor_id, device_id, action, payload)
    VALUES (NEW.group_id, v_actor_type, v_actor_id::uuid, v_device_id::uuid, TG_TABLE_NAME || '.' || lower(TG_OP),
            (to_jsonb(NEW) || jsonb_build_object('phone', mask_phone(NEW.phone)))::text);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_collection_accounts AFTER INSERT OR UPDATE ON collection_accounts
    FOR EACH ROW EXECUTE FUNCTION audit_masked_change();
CREATE TRIGGER trg_audit_collection_proposals AFTER INSERT OR UPDATE ON collection_account_proposals
    FOR EACH ROW EXECUTE FUNCTION audit_masked_change();
CREATE TRIGGER trg_audit_collection_votes AFTER INSERT ON collection_account_votes
    FOR EACH ROW EXECUTE FUNCTION audit_business_change();
CREATE TRIGGER trg_audit_remittances AFTER INSERT OR UPDATE ON remittances
    FOR EACH ROW EXECUTE FUNCTION audit_business_change();

CREATE TRIGGER trg_no_delete_collection_accounts BEFORE DELETE ON collection_accounts
    FOR EACH ROW EXECUTE FUNCTION forbid_delete();
CREATE TRIGGER trg_no_delete_collection_proposals BEFORE DELETE ON collection_account_proposals
    FOR EACH ROW EXECUTE FUNCTION forbid_delete();
CREATE TRIGGER trg_no_delete_collection_votes BEFORE DELETE ON collection_account_votes
    FOR EACH ROW EXECUTE FUNCTION forbid_delete();
CREATE TRIGGER trg_no_delete_remittances BEFORE DELETE ON remittances
    FOR EACH ROW EXECUTE FUNCTION forbid_delete();

GRANT SELECT, INSERT, UPDATE ON collection_accounts, collection_account_proposals, remittances TO mchango_app;
GRANT SELECT, INSERT ON collection_account_votes TO mchango_app;
