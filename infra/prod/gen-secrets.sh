#!/bin/sh
# Crée infra/prod/.env avec des secrets neufs et les adresses api., app. et admin. du domaine donné.
# Sans domaine : adresses gratuites <ip>.sslip.io, qui pointent vers l'IP du serveur.
# Ne remplace jamais un .env existant : les secrets perdus rendraient la base illisible.
#   ./gen-secrets.sh mchango.tech    (domaine : son DNS doit déjà pointer vers le serveur)
#   ./gen-secrets.sh                 (sslip.io, IP publique détectée)
#   ./gen-secrets.sh 1.2.3.4         (sslip.io, IP donnée)
set -eu
cd "$(dirname "$0")"

if [ -f .env ]; then
    echo ".env existe déjà : rien n'est changé." >&2
    exit 1
fi

cible=${1:-$(curl -fsS https://api.ipify.org)}
case "$cible" in
    *[!0-9.]*) domaine=$cible ;;
    *) domaine=$(echo "$cible" | tr . -).sslip.io ;;
esac
rand() { openssl rand -base64 48 | tr -d '\n/+=' | cut -c1-48; }

umask 077
cat > .env <<EOF
# Généré le $(date -u +%Y-%m-%d) par gen-secrets.sh. À SAUVEGARDER hors du serveur (gestionnaire de mots de passe).
API_DOMAIN=api.$domaine
WEB_DOMAIN=app.$domaine
ADMIN_DOMAIN=admin.$domaine

POSTGRES_PASSWORD=$(rand)
MCHANGO_API_DB_PASSWORD=$(rand)
JWT_SECRET=$(rand)
OTP_PEPPER=$(rand)
STAFF_JWT_SECRET=$(rand)
STAFF_SECRET_KEY=$(openssl rand -base64 32)

STAFF_SESSION_HOURS=8
REMINDERS_ENABLED=1
# PILOTE FERMÉ : pas de fournisseur SMS, les codes sont dans « docker compose logs api ».
# Remettre à 0 dès qu'un fournisseur SMS est branché.
SMS_CONSOLE_PILOT=1
# Agent IA du back-office (facultatif). Clé à créer sur console.anthropic.com ; vide = règles seules.
ANTHROPIC_API_KEY=
AI_REVIEWS_PER_DAY=30
EOF

echo "Fichier .env créé (droits 600)."
echo "  API         : https://api.$domaine"
echo "  App web     : https://app.$domaine"
echo "  Back-office : https://admin.$domaine"
echo "Copiez .env dans votre gestionnaire de mots de passe : sans lui, impossible de relire la base."
