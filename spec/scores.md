# Score des participants et des tontines

> Version 0.1 — 26 décembre 2026 — implémenté : `apps/api/src/scores/`, carte « Scores » dans la page d'une tontine (mobile et web).

Une note de 0 à 100 qui dit si les cotisations sont payées à temps. Même règle pour une personne et pour une tontine, assez simple pour être refaite à la main.

## Calcul

Chaque cotisation due vaut des points ; le score est leur moyenne, arrondie.

| Cotisation | Points |
|---|---|
| Confirmée, déclarée au plus tard à la date du tour | 100 |
| Confirmée, déclarée en retard | 50 |
| Manquée : date passée, rien de déclaré | 0 |
| Déclaration rejetée par l'équipe après contestation | 0 |

- **Ne comptent pas** : ce qui attend une confirmation ou est contesté (le payeur n'y est peut-être pour rien), les tours pas encore échus et non payés, les tours annulés, la part du président.
- **Participant** : ses cotisations dans toutes ses tontines. **Tontine** : les cotisations de tous ses membres actifs.
- **Tontine relancée** : elle continue la précédente et garde ses cotisations.
- **24 derniers mois** seulement, d'après la date du tour : une erreur ancienne s'efface.
- **Moins de 3 cotisations comptées : pas de score** (`score: null`, « Nouveau »). Un seul retard ne marque personne.

| Score | Niveau | Libellé |
|---|---|---|
| 90 à 100 | `excellent` | Très régulier |
| 75 à 89 | `good` | Régulier |
| 50 à 74 | `fair` | Assez régulier |
| 0 à 49 | `low` | À améliorer |

Le score est calculé à chaque lecture, jamais stocké : il ne peut pas être périmé ni modifié à la main. La table `trust_scores` (001) reste inutilisée.

## Qui voit quoi

- Le score d'un participant est visible **des membres actifs de la même tontine**, avant la signature comme après. Personne d'autre : `404` pour un non-membre.
- **Le détail** (à temps, en retard, manqués, rejetés) n'est donné qu'à la personne elle-même (`mine`).
- **Travailleurs** : seuls le président et la personne voient un score, comme pour l'état des paiements (`privateScores: true`). Le score de la tontine reste visible de tous.

## À l'écran

Même dessin sur le mobile et sur le web : le score de la tontine en grand, dans un anneau ; puis une carte par participant (photo dans l'anneau de son score, rôle, tour, niveau, nombre sur 100) ; puis ses propres cotisations en quatre cases. Le niveau est toujours écrit, avec une icône : jamais la couleur seule. Sans score, aucun nombre n'est affiché et l'écran dit quand il viendra.

## Ce que ce n'est pas

Ni un score de crédit, ni une garantie de Mchango. Le score **ne bloque rien** : il n'empêche ni de rejoindre, ni de créer, ni de recevoir. Le score d'un participant n'est pas partagé hors de la tontine, sauf s'il accepte d'être recommandé (spec/reseau.md), ni ajouté à l'attestation. Le score d'une tontine sert à la connecter à d'autres, si son président le choisit.

**À faire avant l'ouverture au public :** faire vérifier par un juriste les règles sur les données personnelles (docs/revue-schema.md).

## API

`GET /groups/:id/scores` (membre)

```json
{
  "tontine": { "score": 92, "level": "excellent" },
  "privateScores": false,
  "members": [{ "membershipId": "…", "score": null, "level": null }],
  "mine": { "onTime": 2, "late": 0, "missed": 0, "rejected": 0 }
}
```
