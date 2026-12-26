# Règles pour modifier Mchango

Pour toute personne, ou toute IA, qui change ce code. Le pourquoi : [docs/genie-logiciel.md](docs/genie-logiciel.md).

## Ce qui ne se discute pas

- **Mchango ne détient, ne transfère et ne garantit jamais d'argent.** Pas de solde, de cagnotte ni d'avance. On enregistre des déclarations et des confirmations.
- **Personne ne confirme un paiement à la place du bénéficiaire**, pas même l'équipe.
- **Le journal est en ajout seul.** Toute action qui compte appelle `appendAudit` dans la même transaction.
- **Montants en entiers** (francs, cents), jamais en flottants.
- **Jamais de secret, de vrai numéro ni de vraie photo** dans le code, les tests ou les messages.

## Où va quoi

| Dossier | Rôle |
|---|---|
| `apps/api/src/<domaine>` | Contrôleur (validation, droits) → service (règles, transactions). SQL dans les services |
| `apps/api/src/common`, `infra` | Outils sans règle métier ; ils ne dépendent d'aucun domaine |
| `apps/mobile` | App des membres (Flutter) : un dossier par fonctionnalité dans `lib/ui` |
| `apps/web` | Même app dans le navigateur (Next.js), avec son propre code : un dossier par fonctionnalité dans `src/features` |
| `apps/backoffice` | Administration, pour l'équipe seulement |
| `db` | Migrations SQL numérotées |
| `spec` | Contrat de chaque fonctionnalité |

## Règles de travail

1. **Une fonctionnalité du mobile se fait aussi sur le web**, sans partager de code entre les deux.
2. **La spécification d'abord** : mettre à jour `spec/` avec le code, dans le même changement.
3. **Un test pour chaque règle**, y compris le refus (mauvais rôle, mauvais moment, deux fois).
4. **Un fichier, une responsabilité**, 400 lignes au plus.
5. **Pas de dépendance circulaire** entre les modules de l'API.
6. **Une migration appliquée ne se modifie plus** : on en ajoute une nouvelle, et on la décrit dans `db/README.md`.
7. **Textes en français dans le code**, traduits en swahili, lingala et anglais sur le mobile et le web. Back-office en français.
8. **Icônes : Phosphor seulement**, ajoutées dans `lib/ui/app_icons.dart` (mobile) ou `components/icons.tsx` (web, back-office). Régulier par défaut, gras pour les actions, rempli pour un état, duotone en grand.
9. **Une personne dans une liste : `PersonCard`** (mobile `lib/ui/profile/person_card.dart`, web `components/person.tsx`), jamais une ligne nue. Le statut est écrit, avec son icône.
10. **Restructurer et ajouter une fonction sont deux changements séparés.**

## Avant de dire « c'est fait »

```bash
docker compose up -d --wait
node tools/verifier.mjs
```

Une seule partie : `node tools/verifier.mjs api` (ou `web`, `backoffice`, `mobile`). Dites ce qui n'a pas été vérifié.
