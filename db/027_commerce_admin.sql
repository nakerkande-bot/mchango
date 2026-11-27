-- ============================================================
-- Back-office commerce : rôle « Commerce », commission des boutiques, factures mensuelles
-- ============================================================

-- Rôle d'équipe qui gère les boutiques, les zones et les offres, sans accès aux tontines.
ALTER TYPE staff_role ADD VALUE IF NOT EXISTS 'commerce';

-- Taux de commission convenu avec la boutique (en points de base : 300 = 3 %).
-- Mchango ne touche jamais l'argent des achats : la commission est facturée à la boutique.
ALTER TABLE merchants
    ADD COLUMN commission_bps INT NOT NULL DEFAULT 300 CHECK (commission_bps BETWEEN 0 AND 1000);

-- Facture mensuelle d'une boutique : calculée sur les retraits confirmés du mois (fuseau de
-- Lubumbashi), dans une devise. Une fois émise, seuls l'état de paiement et la note changent.
CREATE TABLE merchant_invoices (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    merchant_id     UUID NOT NULL REFERENCES merchants(id),
    period          DATE NOT NULL CHECK (period = date_trunc('month', period)::date),
    currency        currency_code NOT NULL,
    orders_count    INT NOT NULL CHECK (orders_count > 0),
    base_minor      BIGINT NOT NULL CHECK (base_minor > 0),             -- ventes retirées
    commission_bps  INT NOT NULL CHECK (commission_bps BETWEEN 0 AND 1000),
    commission_minor BIGINT NOT NULL CHECK (commission_minor >= 0),
    status          VARCHAR(10) NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'paid', 'void')),
    issued_by_staff UUID NOT NULL REFERENCES staff(id),
    issued_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    settled_by_staff UUID REFERENCES staff(id),
    settled_at      TIMESTAMPTZ,
    note            VARCHAR(500),
    UNIQUE (merchant_id, period, currency),
    CHECK ((status = 'issued') = (settled_at IS NULL)),
    CHECK (status = 'issued' OR settled_by_staff IS NOT NULL)
);

CREATE INDEX idx_merchant_invoices_period ON merchant_invoices (period, status);

CREATE FUNCTION merchant_invoices_guard() RETURNS TRIGGER AS $$
BEGIN
    IF ROW(NEW.merchant_id, NEW.period, NEW.currency, NEW.orders_count, NEW.base_minor,
           NEW.commission_bps, NEW.commission_minor, NEW.issued_by_staff, NEW.issued_at)
       IS DISTINCT FROM
       ROW(OLD.merchant_id, OLD.period, OLD.currency, OLD.orders_count, OLD.base_minor,
           OLD.commission_bps, OLD.commission_minor, OLD.issued_by_staff, OLD.issued_at)
    THEN
        RAISE EXCEPTION 'une facture émise ne se modifie pas : annulez-la et refaites-la';
    END IF;
    IF OLD.status <> 'issued' THEN
        RAISE EXCEPTION 'cette facture est déjà réglée ou annulée';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_merchant_invoices_guard
    BEFORE UPDATE ON merchant_invoices
    FOR EACH ROW EXECUTE FUNCTION merchant_invoices_guard();

CREATE TRIGGER trg_no_delete_merchant_invoices
    BEFORE DELETE ON merchant_invoices
    FOR EACH ROW EXECUTE FUNCTION forbid_delete();

GRANT SELECT, INSERT, UPDATE ON merchant_invoices TO mchango_app;
