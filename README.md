<p align="center">
  <img src="marketing/logo/officiel/mchango-document.png" alt="Mchango" width="420">
</p>

<p align="center"><b>La tontine de confiance : chaque cotisation, vérifiable.</b></p>

Mchango (« contribution » en swahili) aide les membres d'une tontine à s'organiser et à garder la preuve de chaque paiement. Le payeur déclare, le bénéficiaire confirme, et chaque étape est inscrite dans un journal qu'on ne peut pas modifier sans que cela se voie.

> **Mchango ne détient, ne transfère et ne garantit jamais d'argent.** Les membres se paient entre eux ; l'app garde la preuve.

<table>
<tr>
<td align="center"><img src="docs/images/accueil.jpg" width="190" alt="Accueil"><br>Accueil</td>
<td align="center"><img src="docs/images/tour.jpg" width="190" alt="Le tour en cours"><br>Le tour en cours</td>
<td align="center"><img src="docs/images/payer.jpg" width="190" alt="Déclarer un paiement"><br>Déclarer un paiement</td>
<td align="center"><img src="docs/images/a-verifier.jpg" width="190" alt="À vérifier"><br>À vérifier</td>
</tr>
</table>

<sub>Noms et numéros fictifs.</sub>

## Ce que fait l'app

- **Tours et cotisations** : qui reçoit, qui a payé, qui reste à payer.
- **Double confirmation** : le bénéficiaire confirme avoir reçu, puis le président valide.
- **Règlement signé** par chaque membre avec son PIN, et ordre des tours tiré au sort de façon vérifiable.
- **Reçus et attestations** avec code de vérification et QR code.
- **Score de régularité** des membres et des tontines.
- **Échanges de tour, relance d'une tontine, achats groupés, objectifs d'épargne.**
- **Quatre langues** : français, swahili, lingala et anglais.

**Où en est le projet** : en test. Mchango est pensé pour tous les pays ; la version actuelle commence par la RDC (numéros +243, francs congolais et dollars).

## Essayer

- **Android** : [télécharger l'app de test](https://github.com/nakerkande-bot/mchango/releases/tag/apk-test). Elle a besoin d'un serveur Mchango : voir « Démarrer en local ».
- **Navigateur** : la même app, dans `apps/web`.

## Organisation du dépôt

| Dossier | Contenu | Outils |
|---------|---------|--------|
| [`apps/mobile`](apps/mobile) | App Android des membres | Flutter 3.50 |
| [`apps/web`](apps/web) | La même app, dans le navigateur | Next.js 16 |
| [`apps/api`](apps/api) | Serveur | NestJS 12, Node 22 |
| [`apps/backoffice`](apps/backoffice) | Administration, pour l'équipe seulement | Next.js 16 |
| [`packages/mchango_audit`](packages/mchango_audit) | Vérification du journal sur le téléphone | Dart |
| [`db`](db) | Base de données et migrations | PostgreSQL 16 |
| [`spec`](spec) | Contrat de chaque fonctionnalité | |
| [`docs`](docs) | Fonctionnement, architecture, mise en ligne | |
| [`infra`](infra) | Installation sur un serveur | Docker, Caddy |
| [`marketing`](marketing) | Logo officiel, affiches, publications | |

## Démarrer en local

PostgreSQL et Redis (Docker Desktop), migrations appliquées au premier démarrage :

```bash
docker compose up -d --wait
```

API (copier d'abord `apps/api/.env.example` en `apps/api/.env`) ; les codes SMS s'affichent dans la console :

```bash
cd apps/api && npm install && npm run start:dev
```

## Vérifier que tout fonctionne

Tout d'un coup, ou une partie (`api`, `web`, `backoffice`, `mobile`), base locale démarrée :

```bash
node tools/verifier.mjs
```

Ou séparément :

```bash
cd packages/mchango_audit && dart test
```

```bash
cd apps/mobile && flutter test
```

```bash
cd apps/api && npm test
```

Tests de bout en bout de l'API, sur une base et une base Redis **à part** (`mchango_test`, Redis n°1), recréées à chaque lancement : vos données de développement ne sont jamais touchées :

```bash
cd apps/api && npm run test:e2e
```

```bash
cd apps/backoffice && npm install && npm run build
```

Tests de la base : voir [`db/README.md`](db/README.md).

> `npm install` dans `apps/api` peut échouer avec npm 10 (`Cannot read properties of null (reading 'edgesOut')`, bug du résolveur). Dans ce cas : `npx npm@11 install`.

## Documentation

**Comprendre**
- [Comment fonctionne le logiciel](docs/fonctionnement.md)
- [Architecture et arbitrages](docs/architecture.md)
- [Modèle économique](docs/modele-economique.md)
- Documents Word : [cadrage](docs/word/document-de-cadrage.docx), [fonctionnalités](docs/word/fonctionnalites.docx), [fonctionnement](docs/word/fonctionnement.docx)

**Modifier et mettre en ligne**
- [Règles pour modifier le code](AGENTS.md) et [leurs raisons](docs/genie-logiciel.md)
- [Mise en ligne](docs/mise-en-ligne.md)
- [Clé de signature de l'app Android](docs/cle-apk.md)
- [Revue du schéma de base de données](docs/revue-schema.md)

**Contrats des fonctionnalités**
- Compte : [connexion](spec/auth.md), [PIN oublié](spec/pin-reset.md), [photos](spec/photos.md)
- Tontine : [groupes et invitations](spec/groups.md), [catégories](spec/categories.md), [tirage de l'ordre](spec/draw.md), [part du président](spec/president-fee.md), [relance](spec/relance.md), [suppression](spec/suppression.md), [réseau de tontines](spec/reseau.md)
- Paiements : [tours et cotisations](spec/cycles.md), [reçus](spec/receipts.md), [rappels](spec/reminders.md), [échanges de tour](spec/swaps.md)
- Confiance : [journal](spec/audit-hash.md), [scores](spec/scores.md), [attestations](spec/attestations.md)
- Autres : [objectifs d'épargne](spec/goals.md), [achats groupés](spec/achats.md), [administration](spec/backoffice.md)

## Auteur

Fils Kernel Mulumba Kande
