-- ============================================================
-- Un membre reste connecté à la fois sur son téléphone et sur le web (spec/auth.md) :
-- un seul appareil actif par compte ET par type. Se connecter sur un autre téléphone
-- révoque l'ancien téléphone, sans toucher au navigateur, et inversement.
-- ============================================================

-- La colonne existe depuis 001 ; seules ces deux valeurs sont admises
ALTER TABLE devices
    ADD CONSTRAINT devices_platform_known CHECK (platform IN ('android', 'web'));

DROP INDEX uq_devices_one_active_per_user;
CREATE UNIQUE INDEX uq_devices_one_active_per_platform
    ON devices (user_id, platform) WHERE revoked_at IS NULL;

-- « PIN oublié » : l'appareil lié à l'acceptation garde le type de celui qui l'a demandé
ALTER TABLE pin_reset_requests
    ADD COLUMN device_platform VARCHAR(10) NOT NULL DEFAULT 'android'
        CHECK (device_platform IN ('android', 'web'));
