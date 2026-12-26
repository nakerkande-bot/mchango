# Tontines connectées

> Version 0.1 — 26 décembre 2026 — implémenté : `db/033_connected_tontines.sql`, `apps/api/src/network/`, écran « Tontines connectées » (mobile et web).

Une tontine crédible peut se connecter à d'autres tontines crédibles, pour se parler, acheter ensemble et se recommander des membres. **Aucun argent ne passe d'une tontine à l'autre**, et Mchango ne garantit aucune tontine.

## Crédible

Score de la tontine **de 75 ou plus** (spec/scores.md), donc au moins 3 cotisations comptées. Le score est relu à chaque action : sous 75, la tontine n'est plus dans la liste et ne peut ni demander, ni accepter, ni proposer, ni recommander. Ses connexions restent et reprennent si le score remonte.

**Limite connue :** avec 3 cotisations, quelques amis peuvent fabriquer un bon score. L'écran rappelle que le score n'est pas une garantie.

Une tontine **relancée** continue la précédente : elle garde son score, sa visibilité et ses connexions.

## Se trouver et se parler

1. Le président rend sa tontine **visible** (non visible par défaut).
2. Il voit les autres tontines visibles et crédibles : nom, score, nombre de membres. Rien d'autre.
3. Il envoie une demande ; l'autre président accepte ou refuse.
4. Une fois connectés, **les deux présidents** voient leur nom et leur numéro. Les membres voient seulement le nom et le score de la tontine connectée. Les noms et scores des membres ne sont jamais partagés.

Chaque président peut mettre fin à la connexion. Après un refus, la même tontine ne peut pas redemander pendant 30 jours. Au plus 10 demandes en attente. Un président ne connecte pas deux tontines qu'il préside.

## Acheter ensemble

Le président propose à une tontine connectée une offre **ouverte, déjà proposée à sa propre tontine**. L'autre président la montre à ses membres (partage habituel, spec/achats.md) ou l'écarte. Toutes les commandes comptent pour le même palier ; chacun paie la boutique directement.

## Recommander un membre

Possible quand la tontine connectée **prépare un nouveau cycle et a une place libre**.

| Étape | Qui | Statut |
|---|---|---|
| Recommander un membre actif de sa tontine | président | `proposed` |
| Accepter que son nom et son score soient montrés | le membre | `agreed` |
| Accepter ce membre | président de l'autre tontine | `approved` |
| Accepter le règlement et rejoindre | le membre | `joined` |

Chacun peut refuser à son étape (`declined`). Avant `agreed`, l'autre président ne voit rien, pas même qu'il y a une recommandation. Un refus ne se redemande pas pour la même tontine, et l'auteur n'apprend pas qui a refusé.

## Journal

`network.*` dans la chaîne des tontines concernées : visibilité, demande, réponse, fin, achat proposé. Les recommandations vont dans la chaîne de leur auteur, pas dans celle du groupe : un refus ne regarde pas les autres membres.

## API

| Méthode | Chemin | Qui |
|---|---|---|
| `GET` | `/groups/:id/network` | membre ; demandes, numéros, achats et recommandations : président |
| `PUT` | `/groups/:id/network/visibility` `{ visible }` | président |
| `GET` | `/groups/:id/network/tontines` | président d'une tontine visible et crédible |
| `POST` | `/groups/:id/network/links` `{ tontineId }` | président |
| `POST` | `/network/links/:id/decision` `{ decision: accept \| decline \| cancel \| end }` | un des deux présidents |
| `POST` | `/network/links/:id/offers` `{ offerId }` | un des deux présidents |
| `POST` | `/network/offers/:id/dismiss` | président qui reçoit |
| `POST` | `/network/links/:id/recommendations` `{ membershipId }` | un des deux présidents |
| `GET` | `/me/recommendations` | le membre recommandé |
| `POST` | `/network/recommendations/:id/decision` `{ decision: agree \| join \| approve \| decline }` | le membre, ou le président qui reçoit |

## Pas encore fait

SMS à l'arrivée d'une demande ; signaler une tontine ; retirer une tontine de la liste depuis le back-office.
