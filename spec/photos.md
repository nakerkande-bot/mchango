# Photo de profil : contrat de l'API

Implémentation : [`apps/api/src/profile/`](../apps/api/src/profile/). Tests : [`apps/api/test/photos.e2e-spec.ts`](../apps/api/test/photos.e2e-spec.ts).

## Règles

- **Chaque participant d'une tontine a sa photo.** Sans photo, on ne peut ni créer une tontine, ni en rejoindre une, ni signer le règlement (`409`). Comme tous doivent signer, aucune tontine ne démarre avec un participant sans photo.
- Un membre d'une tontine déjà démarrée continue à payer, confirmer et consulter sans photo : l'app la lui demande à chaque ouverture, sans le bloquer.
- Une seule photo par compte. La remplacer **efface** l'ancienne ; le journal ne garde que l'empreinte.
- Visible du membre lui-même et de ceux qui partagent une tontine avec lui, jamais du public (`404` sinon).
- **On voit qui reçoit avant de payer** : la photo du bénéficiaire est affichée en grand sur la carte du tour en cours, sur la page du tour et sur l'écran « J'ai payé » (mobile ; sur le web, le formulaire est sous la photo), et en petit dans la liste des tours. Sans photo : ses initiales.
- Le serveur retire le lieu, la date et le modèle du téléphone cachés dans le fichier ; seule l'orientation reste.
- JPEG ou PNG, reconnus à leur contenu, 600 Ko au plus. Les apps envoient une image de 480 pixels.

- **L'équipe peut retirer** une photo : visage absent (`no_face`), autre personne (`not_you`), image déplacée (`offensive`). L'image est effacée ; le membre lit le motif à l'ouverture suivante et doit en mettre une autre pour créer, rejoindre ou signer. Journal : `staff.user_photo_removed`.

## Points d'accès

| Route | |
|-------|-|
| `POST /me/photo` → 201 | Octets bruts, `Content-Type: image/jpeg` ou `image/png`. Réponse : `{ "photo": "/users/<id>/photo?v=…" }` |
| `GET /users/:id/photo` → 200 | L'image, avec `Authorization: Bearer …` |
| `GET /admin/users/:id/photo` | Équipe (support, conformité, super admin) |
| `POST /admin/users/:id/photo/remove` → 200 | Mêmes rôles : `{ "reason": "no_face", "version": "<12 caractères>" }`. `409` si le membre a changé de photo depuis |

`GET /me` porte `photoRemoved` : le motif du dernier retrait, ou `null`. `GET /me` et chaque membre de `GET /groups/:id` portent `photo` : cette adresse, ou `null`.
