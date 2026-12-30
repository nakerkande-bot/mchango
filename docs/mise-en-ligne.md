# Mise en ligne : premier test en production (pilote fermé)

Ce guide met Mchango en ligne sur **un seul petit serveur, pour environ 5 € par mois**. Il couvre l'API, l'app web des membres, la base PostgreSQL, Redis, le back-office et le HTTPS automatique. Durée : environ 30 minutes, dont 10 minutes de compilation.

> **Pilote fermé seulement.** Sans fournisseur SMS, les codes de connexion ne partent pas par SMS : ils s'affichent dans les journaux du serveur, et vous les transmettez vous-même aux testeurs. N'ouvrez pas l'app au public dans ce mode.

## Ce qu'il faut

| Élément | Choix proposé | Coût indicatif (à vérifier au moment d'acheter) |
|---|---|---|
| Serveur | VPS LWS (Debian 13), ou Hetzner Cloud, plus petit serveur (CX22/CX23), Ubuntu 24.04 | selon la formule LWS ; environ 4,50 € par mois chez Hetzner |
| Adresse + HTTPS | `api.`, `app.` et `admin.mchango.tech` + Let's Encrypt | prix du domaine ; HTTPS gratuit |
| Distribution de l'APK | lien de la release GitHub `apk-test`, ou Firebase App Distribution | gratuit |
| Sauvegardes | `backup.sh` chaque nuit (+ Backblaze B2 en option) | gratuit |
| Surveillance | UptimeRobot (offre gratuite) | gratuit |

## 1. Créer le serveur

### Chez LWS (VPS déjà commandé)
1. Gardez **Debian 13**. Ne cliquez pas sur **Réinstallation OS** : cela efface le serveur.
2. **Sur votre PC**, créez une clé SSH si vous n'en avez pas (`ssh-keygen -t ed25519`), puis collez la clé **publique** (`id_ed25519.pub`) dans **Clés SSH**. La clé sans `.pub` ne quitte jamais votre PC.
3. **Firewall** : n'ouvrez en entrée que **22** (SSH), **80** et **443**.
4. Notez l'**adresse IP**, affichée à droite dans « Informations sur le compte ».
5. Dans **Utilisation des ressources**, vérifiez la mémoire et le disque : la compilation en demande plus que le fonctionnement.

### Chez Hetzner
1. Créez un compte sur hetzner.com, puis un projet.
2. **Sur votre PC**, créez une clé SSH si vous n'en avez pas. Dans PowerShell :
   ```
   ssh-keygen -t ed25519
   ```
   La clé publique est dans `C:\Users\<vous>\.ssh\id_ed25519.pub`.
3. **Add Server** :
   - image **Ubuntu 24.04** ;
   - le plus petit type (CX22 ou CX23) ;
   - une région en Europe (Falkenstein, Nuremberg ou Helsinki) ;
   - collez votre **clé SSH publique** ;
   - pas de mot de passe root.
4. **Firewall** (onglet Firewalls) : n'ouvrez en entrée que **22** (SSH), **80** et **443**.
5. Notez l'**adresse IPv4** du serveur, par exemple `5.75.1.2`.

### Faire pointer le domaine vers le serveur
Dans la zone DNS de `mchango.tech`, créez trois enregistrements **A** vers l'adresse IPv4 du serveur : `api`, `app` et `admin`. N'ajoutez pas d'enregistrement AAAA (IPv6) pour ces noms, sauf si l'IPv6 du serveur est configurée. Attendez que `nslookup api.mchango.tech` donne la bonne adresse : sans cela, le HTTPS ne peut pas être créé.

Pas de domaine ? `sh gen-secrets.sh` sans rien derrière crée des adresses gratuites `<ip>.sslip.io`.

## 2. Installer Mchango sur le serveur
Depuis PowerShell, connectez-vous :
```
ssh root@5.75.1.2
```
Puis, sur le serveur :
```bash
apt update && apt -y upgrade && apt -y install git curl openssl cron unattended-upgrades
curl -fsSL https://get.docker.com | sh
git clone https://github.com/kandefilskernel/mchango.git && cd mchango
git checkout mise-en-ligne     # branche à envoyer d'abord sur GitHub, tant que main n'est pas à jour
cd infra/prod
sh gen-secrets.sh mchango.tech # crée .env : secrets neufs et adresses du domaine
COMPOSE_PARALLEL_LIMIT=1 docker compose build   # une image à la fois : moins de mémoire
docker compose up -d
```
`gen-secrets.sh` affiche les adresses de l'API, de l'app web et du back-office. **Copiez le contenu de `.env` dans votre gestionnaire de mots de passe** (`cat .env`). Sans lui, la base ne peut pas être relue après une réinstallation.

Vérifiez dans votre navigateur : `https://api.mchango.tech/health` doit afficher `{"status":"ok"}`. Ouvrez ensuite `https://app.mchango.tech` : l'accueil de l'app web doit s'afficher.

**Choisissez l'adresse avant d'inviter les testeurs.** La clé de chaque membre est rangée dans son navigateur, pour cette adresse précise : si elle change, il faut reconnecter chaque navigateur. Pour changer de domaine, modifiez `API_DOMAIN`, `WEB_DOMAIN` et `ADMIN_DOMAIN` dans `.env`, puis relancez avec `--build` : l'adresse de l'API est écrite dans l'app web à la compilation.

## 3. Votre compte administrateur
```bash
docker compose exec api node dist/cli/create-staff.js --email vous@exemple.com --name "Votre nom" --out /tmp/admin.txt
docker compose exec api cat /tmp/admin.txt
docker compose exec api rm /tmp/admin.txt
```
- Ajoutez le secret dans **Google Authenticator**.
- Connectez-vous sur `https://admin.mchango.tech`, puis changez le mot de passe provisoire.
- En production, **le code 000000 ne marche pas** : la double authentification est obligatoire.

## 4. L'app des testeurs, branchée sur le serveur
1. Sur GitHub, ouvrez le dépôt, puis **Settings → Secrets and variables → Actions → Variables**, et créez la variable `MCHANGO_API_URL` = `https://api.mchango.tech`.
2. Allez dans **Actions → APK Android → Run workflow**, sur la branche `mise-en-ligne`.
3. Environ 10 minutes plus tard, l'APK est disponible sur le même lien qu'avant : `https://github.com/nakerkande-bot/mchango/releases/download/apk-test/mchango-test.apk`.
4. Envoyez ce lien aux testeurs. Ils doivent autoriser l'installation d'applications inconnues.

*Option :* **Firebase App Distribution** (gratuit). Créez un projet Firebase, ajoutez une app Android `cd.mchango.mchango`, téléversez l'APK et invitez les testeurs par e-mail. Ils reçoivent les mises à jour.

## 5. Donner les codes de connexion aux testeurs (pilote)
Quand un testeur demande un code dans l'app :
```bash
docker compose logs --since 10m api | grep SMS
```
Repérez la ligne de son numéro et **dites-lui le code de vive voix ou par appel**, jamais en public. Le code expire en 5 minutes.

## 6. Sauvegardes chaque nuit
```bash
crontab -e
```
Ajoutez la ligne :
```
30 2 * * * sh /root/mchango/infra/prod/backup.sh >> /var/log/mchango-backup.log 2>&1
```
Les 14 dernières sauvegardes sont gardées dans `infra/prod/backups/`. **Une sauvegarde qui reste sur le même serveur ne protège pas d'une panne du serveur.** Copiez-les ailleurs : configurez `rclone` avec une destination nommée `sauvegarde:` (par exemple Backblaze B2, 10 Go gratuits) et `backup.sh` l'utilisera tout seul.

Pour restaurer :
```bash
gunzip -c backups/<fichier>.sql.gz | docker compose exec -T postgres psql -U postgres mchango
```
Restaurez dans une base vide.

## 7. Surveillance
Sur uptimerobot.com (gratuit), créez une sonde HTTP sur `https://api.mchango.tech/health/ready`. Elle vérifie l'API, la base et Redis (réponse `503` si l'une ne répond pas). Vous serez prévenu par e-mail en cas de panne.

Ce qui se répare tout seul, sans vous :
- un service qui plante est relancé par Docker (`restart: unless-stopped`) ;
- une API, une app web ou un back-office **figé** (qui ne répond plus sans s'arrêter) est détecté en 1 min 30 environ par le contrôle de santé, arrêté, puis relancé ;
- les journaux Docker sont limités à 5 × 10 Mo par service : ils ne rempliront pas le disque.

Ce qui ne se répare pas tout seul : une panne du serveur lui-même, un disque plein pour une autre raison, une base de données arrêtée. C'est pour cela que la sonde UptimeRobot reste utile.

## 8. Mettre à jour
```bash
cd /root/mchango && git pull && cd infra/prod && COMPOSE_PARALLEL_LIMIT=1 docker compose build && docker compose up -d
```
Les nouvelles migrations de `db/` s'appliquent toutes seules (service `migrate`). Celles déjà appliquées sont notées dans `schema_migrations`.

## Avant d'ouvrir au public
- [ ] Fournisseur SMS branché, et `SMS_CONSOLE_PILOT=0` dans `.env`.
- [ ] CGU et politique de confidentialité, relues par un juriste.
- [ ] Sauvegardes copiées hors du serveur, et une restauration testée.
- [ ] APK de production signé, et compte Google Play (25 $ une fois).
- [ ] Traductions swahili et lingala relues par des locuteurs.
- [ ] Au moins deux serveurs (ou une base gérée séparée) : aujourd'hui, une panne du serveur arrête tout.

## Ce qui tourne sur le serveur

| Service | Rôle | Ouvert sur Internet |
|---|---|---|
| `caddy` | HTTPS automatique, renvoie vers l'API, l'app web et le back-office | oui (80, 443) |
| `api` | API NestJS, relancée si elle plante ou se fige | non (derrière Caddy) |
| `web` | App web des membres (Next.js), relancée si elle plante ou se fige | non (derrière Caddy) |
| `backoffice` | Back-office Next.js, relancé s'il plante ou se fige | non (derrière Caddy) |
| `postgres` | Base de données (volume `pgdata`) | non |
| `redis` | Codes, limites, sessions (volume `redisdata`) | non |
| `migrate` | Applique les migrations au démarrage, puis s'arrête | non |
