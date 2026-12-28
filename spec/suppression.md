# Supprimer une tontine

Le président peut supprimer sa tontine **tant que personne n'y a déclaré de paiement**. Après, il reste des preuves et peut-être des tours à rendre : personne ne doit pouvoir les faire disparaître.

Implémentation : [`apps/api/src/groups/deletion.service.ts`](../apps/api/src/groups/deletion.service.ts). Tests : [`apps/api/test/group-deletion.e2e-spec.ts`](../apps/api/test/group-deletion.e2e-spec.ts).

## Quand

| La tontine | Supprimer |
|---|---|
| En préparation | oui |
| En cours, aucun paiement déclaré | oui |
| En cours, au moins un paiement (cotisation ou part du président) déclaré, confirmé ou contesté | non (`409`) |
| Suspendue par l'équipe | non (`409`) : l'équipe la réactive d'abord |
| Terminée | non (`409`) : son historique sert de preuve |

Un paiement rejeté ne compte pas : c'est la même règle que pour le retrait d'un participant ([`backoffice.md`](backoffice.md)).

## Ce qui se passe

Dans une seule transaction, avec un verrou sur la tontine (aucun paiement ne se déclare pendant ce temps) :

- le statut devient `deleted` ; les adhésions passent à `removed`, donc la tontine disparaît de l'app de **tous** les membres et ses adresses répondent `404` ;
- les codes d'invitation encore valables sont annulés, les tours et les échanges en attente aussi ;
- si elle continuait une tontine terminée ([`relance.md`](relance.md)), le lien est retiré : l'ancienne peut être relancée de nouveau ;
- le journal garde tout, avec `group.deleted` (`status_before`, `members`, `previous_group_id`). **Rien n'est effacé de la base** ; l'équipe voit encore la tontine, marquée « Supprimée ».

Ensuite, chaque autre membre reçoit un **SMS** dans sa langue : la tontine n'existe plus, il ne faut rien y payer. Un SMS en échec n'annule pas la suppression.

Une tontine supprimée ne revient pas, et ne compte ni dans les scores ni dans les attestations.

## API

| Méthode | Chemin | Qui | Effet |
|---------|--------|-----|-------|
| `POST` | `/groups/:id/delete` | président | → 200 `{ deleted: true }` |

`GET /groups/:id` ajoute `canDelete` : vrai pour le président quand la suppression est possible.

Erreurs : `403` membre qui n'est pas président ; `404` non-membre, ou tontine déjà supprimée ; `409` selon le tableau ci-dessus.

## Dans l'app

« Supprimer la tontine » est dans l'onglet « Infos », et aussi dans « Préparation », sous « Modifier la tontine », tant qu'elle n'a pas démarré. Le bouton ouvre une confirmation qui dit que c'est définitif. Quand un paiement l'empêche, le président lit pourquoi à la place du bouton.
