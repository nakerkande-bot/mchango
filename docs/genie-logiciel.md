# Génie logiciel augmenté : comment Mchango est construit

« Augmenté » : des personnes et une IA travaillent sur le même code. L'IA va vite ; il faut donc que les règles soient écrites, et que des contrôles automatiques arrêtent les erreurs. Les règles courtes sont dans [`AGENTS.md`](../AGENTS.md).

| Principe | Dans Mchango |
|---|---|
| L'humain décide | Les règles métier et l'argent se décident avec le responsable du projet ; une analyse IA du back-office ne prend jamais de décision |
| Contrat écrit | `spec/` décrit chaque fonctionnalité, `db/` le modèle de données |
| Petits modules | Un domaine par dossier, une responsabilité par fichier, 400 lignes au plus |
| Dépendances dans un seul sens | `infra` et `common` ne connaissent aucun domaine ; pas de boucle |
| Preuve par les tests | Unitaires, bout en bout sur une vraie base, écrans mobiles, traductions |
| Contrôle automatique | `tools/structure.mjs`, `tools/verifier.mjs`, GitHub Actions à chaque envoi |
| Traçabilité | Journal chaîné dans le produit, historique Git et spécifications pour le code |

## Modules de l'API

```
ai → admin, groups, auth
admin → groups, purchases, profile, auth
contributions, goals, swaps, scores → groups, auth
network → scores, groups, profile, auth
groups → profile, auth
profile, purchases, attestations → auth
tous → common, infra
```

## Une fonctionnalité, un dossier

Le même nom partout, pour trouver vite :

| Fonctionnalité | API (`apps/api/src`) | Mobile (`lib/ui`) | Web (`src/features`) | Contrat |
|---|---|---|---|---|
| Connexion, PIN | `auth` | `auth` | `auth` | `auth.md`, `pin-reset.md` |
| Accueil | — | `home` | `home` | — |
| Tontines | `groups` | `groups` | `groups` | `groups.md`, `draw.md`, `relance.md`, `president-collecteur.md` |
| Tours et paiements | `contributions` | `cycles` | `cycles` | `cycles.md`, `president-fee.md` |
| Reçus | `contributions` | `receipts` | `receipts` | `receipts.md` |
| Carnet | `contributions` | `carnet` | `carnet` | `cycles.md` |
| Échanges de tour | `swaps` | `swaps` | `swaps` | `swaps.md` |
| Objectifs | `goals` | `goals` | `goals` | `goals.md` |
| Scores | `scores` | `scores` | `scores` | `scores.md` |
| Tontines connectées | `network` | `network` | `network` | `reseau.md` |
| Achats groupés | `purchases` | `purchases` | `purchases` | `achats.md` |
| Attestations | `attestations` | `attestations` | `attestations` | `attestations.md` |
| Historique | `groups` | `history` | `history` | `audit-hash.md` |
| Photos | `profile` | `profile` | `profile` | `photos.md` |
| Avis | `ai` | `feedback` | `feedback` | — |

Sur le web, `src/components` contient seulement les pièces communes (boutons, champs, icônes) : elles ne dépendent d'aucune fonctionnalité, ni `src/lib`. `tools/structure.mjs` le vérifie.

**Back-office** (`apps/api/src/admin`) : `team` (session, comptes), `support` (« À traiter », notes, SMS), `members`, `tontines`, `member-removal`, `oversight` (`disputes`, `audit-log`), `fraud-alerts`, `exports`, `dashboard`, `commerce-admin`.

**Cotisations** (`apps/api/src/contributions`) : `contributions` (déclarer, répondre), `cycles` (lire les tours), `receipts`, `carnet`, `president-fees`, `risk`.

## Dette connue

Aucun fichier ne dépasse 400 lignes. À surveiller : `group_screen.dart` et `create_group_screen.dart`, proches de la limite.
