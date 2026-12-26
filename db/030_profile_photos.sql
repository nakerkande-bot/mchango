-- ============================================================
-- Photo de profil : chaque participant d'une tontine se fait reconnaître (spec/photos.md).
-- Une seule photo par compte. La remplacer efface vraiment l'ancienne : c'est une donnée
-- personnelle, le journal ne garde que son empreinte.
-- ============================================================
CREATE TABLE user_photos (
    user_id      UUID PRIMARY KEY REFERENCES users(id),
    content_type VARCHAR(20) NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png')),
    bytes        BYTEA NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 600000),
    sha256       CHAR(64) NOT NULL,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT user_photos_sha256 CHECK (sha256 = encode(sha256(bytes), 'hex'))
);

GRANT SELECT, INSERT, UPDATE ON user_photos TO mchango_app;
