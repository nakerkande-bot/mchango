# Mchango — web des membres (Next.js)

La même app que `apps/mobile`, dans le navigateur, avec son propre code. Présentation au format
téléphone, centrée sur les grands écrans. L'administration reste dans `apps/backoffice`.

```bash
npm install && npm run dev
```

Ouvre `http://localhost:3002`. L'API doit autoriser cette origine
(`CORS_ORIGINS=http://localhost:8080,http://localhost:3002` dans `apps/api/.env`).
Adresse de l'API : `NEXT_PUBLIC_API_URL` (par défaut `http://localhost:3000`).

## État

Fait : inscription, connexion d'un navigateur (code SMS + PIN), « PIN oublié », déverrouillage par PIN,
verrouillage après 2 minutes, mes tontines, créer, rejoindre (aperçu du règlement), inviter, ordre des
tours (flèches ou tirage), signature et démarrage, tours, « J'ai payé » (lecture du SMS collé),
« J'ai reçu », témoin, contestation, part du président, reçus avec QR code, carnet, historique vérifié
dans le navigateur (`npm test` le contrôle avec `spec/test-vectors`), confirmation d'un garant,
échanges de tour, objectifs d'épargne, achats groupés (offres, réservation, commandes, discussion,
propositions au groupe, espace boutique avec photos), modifier, quitter et relancer une tontine, jour
de paie, attestation, avis, ouverture par empreinte (ou visage, Windows Hello), écoute à voix haute, français, swahili, lingala et anglais.

## Langues

Les textes sont écrits en français dans `tr("…")` ; les traductions sont dans `src/lib/i18n/`. Les
erreurs de l'API sont traduites par `i18n/server.ts`. `npm test` échoue si une traduction manque.
Swahili et lingala : à faire relire par des locutrices avant le pilote.

## Sécurité dans le navigateur

- Clé Ed25519 générée par WebCrypto, **non exportable**, gardée dans IndexedDB.
- PIN jamais stocké : seule une empreinte PBKDF2 sert au déverrouillage.
- Jeton d'accès en mémoire seulement : recharger la page redemande le PIN.
- Il faut HTTPS (ou `localhost`) et un navigateur récent (Ed25519 dans WebCrypto).
