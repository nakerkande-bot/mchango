# Clé de signature de l'APK de test

Android n'accepte une mise à jour que si elle est signée avec **la même clé** que la version installée. Sans clé fixe, chaque fabrication sur GitHub en crée une nouvelle, et il faut désinstaller l'app à chaque fois.

## Où est la clé

- Sur l'ordinateur du responsable, **hors du projet** : le fichier `.p12` et son mot de passe.
- Dans les secrets GitHub du dépôt : `APK_KEYSTORE_BASE64` (le fichier, en texte) et `APK_KEYSTORE_PASSWORD`.
- Jamais dans le dépôt, qui est public. Jamais dans un message.

Gardez-en une copie en lieu sûr (clé USB, gestionnaire de mots de passe). **Perdue**, elle oblige à désinstaller une fois. **Volée**, elle permet de fabriquer une fausse mise à jour : il faut alors en créer une autre.

## Comment elle sert

`.github/workflows/android-apk.yml` la lit dans les secrets, signe l'APK, puis compare l'empreinte publique du certificat avec celle attendue. Une autre clé bloque la publication. S'il manque un secret, la fabrication s'arrête dès le début et dit lequel.

Changer de clé : remplacer les deux secrets et l'empreinte `EXPECTED` du workflow.

Cette clé ne sert qu'aux APK de **test**. La version publiée sur le Play Store aura la sienne.
