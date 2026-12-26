# Relancer une tontine terminée, quitter avant le démarrage

> Version 0.1 — 22 décembre 2026 — implémenté : `db/028_relaunch_swap_compensation.sql`, `apps/api/src/groups/lifecycle.service.ts`, `relaunch_screen.dart`.

## Relancer

- **Seul le président**, et seulement quand la tontine est `closed` (tous les tours payés).
- **Une tontine est relancée une seule fois** (index unique sur `previous_group_id`) : le cycle suivant part du dernier.
- **Repris** : nom, type, devise, montant, fréquence, jour de paie, part du président, rôles, et l'ordre de réception réel du cycle terminé (échanges compris), resserré si des membres ne continuent pas. Avant le démarrage, le président peut modifier le nom, le montant, la fréquence, la date, la taille, sa part et l'ordre ; pas la devise ni le type.
- **Non repris** : paiements, reçus, litiges, objectifs, signatures. L'ancienne tontine reste consultable.
- **Être repris ne vaut pas accord.** La nouvelle tontine est en préparation ; elle ne démarre que lorsque chaque membre a signé le règlement. `rules_accepted_at` reste vide pour les membres repris.

## Quitter avant le démarrage

Un membre qui ne veut pas participer se retire tant que la tontine est en préparation ; sinon, son absence de signature bloquerait tout le groupe. L'ordre des tours est alors effacé et le président le fixe de nouveau. Le président ne peut pas quitter. Une fois retiré, le membre ne peut pas revenir dans cette tontine.

## API

| Méthode | Chemin | Qui | Effet |
|---------|--------|-----|-------|
| `POST` | `/groups/:id/relaunch` | président | `{ startDate, membershipIds? }` → 201, la nouvelle tontine (`draft`) |
| `POST` | `/groups/:id/leave` | membre | → 200 `{ left: true }` |

`GET /groups/:id` ajoute `relaunched` et `nextGroupId` (seulement si l'appelant fait partie du nouveau cycle).

Erreurs : 409 tontine non terminée ou déjà relancée, moins de 2 membres, départ après le démarrage ; 403 pour un non-président (relance) ou le président (départ) ; 400 si la liste contient un non-membre ou oublie le président.
