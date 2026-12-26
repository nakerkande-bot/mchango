-- ============================================================
-- Tontines crédibles connectées entre elles (spec/reseau.md) : se trouver, acheter ensemble,
-- recommander un membre. Aucun argent ne passe d'une tontine à l'autre.
--
-- Une tontine relancée continue la précédente (028) : tout se rattache à sa première tontine,
-- la « racine », et agit sur la dernière, la « courante ».
-- ============================================================
CREATE FUNCTION tontine_root(p_group UUID) RETURNS UUID AS $$
    WITH RECURSIVE up AS (
        SELECT id, previous_group_id FROM groups WHERE id = p_group
        UNION ALL
        SELECT g.id, g.previous_group_id FROM groups g JOIN up ON g.id = up.previous_group_id)
    SELECT id FROM up WHERE previous_group_id IS NULL
$$ LANGUAGE sql STABLE;

CREATE FUNCTION tontine_current(p_root UUID) RETURNS UUID AS $$
    WITH RECURSIVE down AS (
        SELECT id FROM groups WHERE id = p_root
        UNION ALL
        SELECT g.id FROM groups g JOIN down ON g.previous_group_id = down.id)
    SELECT id FROM down d WHERE NOT EXISTS (SELECT 1 FROM groups g WHERE g.previous_group_id = d.id)
$$ LANGUAGE sql STABLE;

-- Visible des autres présidents : jamais sans que le président l'ait choisi
CREATE TABLE tontine_listings (
    group_id   UUID PRIMARY KEY REFERENCES groups(id),
    visible    BOOLEAN NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TYPE tontine_link_status AS ENUM ('pending', 'accepted', 'declined', 'cancelled', 'ended');

CREATE TABLE tontine_links (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id        UUID NOT NULL REFERENCES groups(id),      -- racine qui demande
    target_group_id UUID NOT NULL REFERENCES groups(id),      -- racine qui répond
    status          tontine_link_status NOT NULL DEFAULT 'pending',
    requested_by    UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    decided_by      UUID REFERENCES users(id),
    decided_at      TIMESTAMPTZ,
    CHECK (group_id <> target_group_id),
    CHECK ((status = 'pending') = (decided_at IS NULL)),
    CHECK ((decided_at IS NULL) = (decided_by IS NULL))
);
-- Une seule demande ou connexion à la fois entre deux tontines, dans un sens ou dans l'autre
CREATE UNIQUE INDEX uq_tontine_links_pair
    ON tontine_links (least(group_id, target_group_id), greatest(group_id, target_group_id))
    WHERE status IN ('pending', 'accepted');
CREATE INDEX idx_tontine_links_group  ON tontine_links (group_id);
CREATE INDEX idx_tontine_links_target ON tontine_links (target_group_id);

CREATE FUNCTION tontine_links_guard() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'pending' THEN
            RAISE EXCEPTION 'une connexion commence par une demande';
        END IF;
        IF tontine_root(NEW.group_id) <> NEW.group_id OR tontine_root(NEW.target_group_id) <> NEW.target_group_id THEN
            RAISE EXCEPTION 'une connexion se rattache à la première tontine';
        END IF;
        RETURN NEW;
    END IF;
    IF (NEW.group_id, NEW.target_group_id, NEW.requested_by, NEW.created_at)
       IS DISTINCT FROM (OLD.group_id, OLD.target_group_id, OLD.requested_by, OLD.created_at)
       OR NOT ((OLD.status = 'pending' AND NEW.status IN ('accepted', 'declined', 'cancelled'))
               OR (OLD.status = 'accepted' AND NEW.status = 'ended')) THEN
        RAISE EXCEPTION 'connexion : changement interdit (% vers %)', OLD.status, NEW.status;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_tontine_links_guard BEFORE INSERT OR UPDATE ON tontine_links
    FOR EACH ROW EXECUTE FUNCTION tontine_links_guard();

-- Achat groupé proposé à une tontine connectée. Son président décide de le montrer à ses membres.
CREATE TABLE link_offers (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    link_id       UUID NOT NULL REFERENCES tontine_links(id),
    offer_id      UUID NOT NULL REFERENCES offers(id),
    from_group_id UUID NOT NULL REFERENCES groups(id),        -- racine qui propose
    proposed_by   UUID NOT NULL REFERENCES users(id),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    dismissed_at  TIMESTAMPTZ,
    UNIQUE (link_id, offer_id)
);

CREATE TYPE recommendation_status AS ENUM ('proposed', 'agreed', 'approved', 'joined', 'declined');

-- Membre recommandé. Son nom n'est montré à l'autre tontine qu'après son accord (« agreed »),
-- et lui seul se fait membre (« joined »).
CREATE TABLE member_recommendations (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    link_id        UUID NOT NULL REFERENCES tontine_links(id),
    from_group_id  UUID NOT NULL REFERENCES groups(id),
    group_id       UUID NOT NULL REFERENCES groups(id),       -- tontine en préparation qui l'accueille
    user_id        UUID NOT NULL REFERENCES users(id),
    recommended_by UUID NOT NULL REFERENCES users(id),
    status         recommendation_status NOT NULL DEFAULT 'proposed',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (user_id <> recommended_by),
    UNIQUE (group_id, user_id)                                -- un refus ne se redemande pas
);
CREATE INDEX idx_recommendations_user ON member_recommendations (user_id) WHERE status IN ('proposed', 'agreed', 'approved');

CREATE FUNCTION member_recommendations_guard() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'proposed' THEN
            RAISE EXCEPTION 'une recommandation commence par une proposition au membre';
        END IF;
        RETURN NEW;
    END IF;
    IF (NEW.link_id, NEW.from_group_id, NEW.group_id, NEW.user_id, NEW.recommended_by, NEW.created_at)
       IS DISTINCT FROM (OLD.link_id, OLD.from_group_id, OLD.group_id, OLD.user_id, OLD.recommended_by, OLD.created_at)
       OR NOT ((OLD.status = 'proposed' AND NEW.status IN ('agreed', 'declined'))
               OR (OLD.status = 'agreed' AND NEW.status IN ('approved', 'declined'))
               OR (OLD.status = 'approved' AND NEW.status IN ('joined', 'declined'))) THEN
        RAISE EXCEPTION 'recommandation : changement interdit (% vers %)', OLD.status, NEW.status;
    END IF;
    IF NEW.status IN ('agreed', 'joined') THEN
        PERFORM require_actor(NEW.user_id, 'accord du membre recommandé');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_member_recommendations_guard BEFORE INSERT OR UPDATE ON member_recommendations
    FOR EACH ROW EXECUTE FUNCTION member_recommendations_guard();

CREATE TRIGGER trg_no_delete_tontine_links BEFORE DELETE ON tontine_links
    FOR EACH ROW EXECUTE FUNCTION forbid_delete();
CREATE TRIGGER trg_no_delete_link_offers BEFORE DELETE ON link_offers
    FOR EACH ROW EXECUTE FUNCTION forbid_delete();
CREATE TRIGGER trg_no_delete_member_recommendations BEFORE DELETE ON member_recommendations
    FOR EACH ROW EXECUTE FUNCTION forbid_delete();

GRANT SELECT, INSERT, UPDATE ON tontine_listings, tontine_links, link_offers, member_recommendations TO mchango_app;
