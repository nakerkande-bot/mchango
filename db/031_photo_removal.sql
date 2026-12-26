-- ============================================================
-- L'équipe retire une photo de profil fausse ou déplacée (spec/photos.md).
-- L'image est effacée ; il ne reste que le motif, montré au membre pour qu'il en mette une autre.
-- ============================================================
ALTER TABLE user_photos
    ALTER COLUMN content_type DROP NOT NULL,
    ALTER COLUMN bytes DROP NOT NULL,
    ALTER COLUMN sha256 DROP NOT NULL,
    ADD COLUMN removed_at TIMESTAMPTZ,
    ADD COLUMN removed_reason VARCHAR(20) CHECK (removed_reason IN ('no_face', 'not_you', 'offensive')),
    -- Une photo, ou un retrait avec son motif : jamais les deux, jamais ni l'un ni l'autre
    ADD CONSTRAINT user_photos_present_or_removed CHECK (
        (removed_at IS NULL AND removed_reason IS NULL AND num_nulls(bytes, sha256, content_type) = 0)
        OR (removed_at IS NOT NULL AND removed_reason IS NOT NULL AND num_nonnulls(bytes, sha256, content_type) = 0));
