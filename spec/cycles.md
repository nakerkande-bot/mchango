# Tours, cycles et cotisations : contrat de l'API

Implémentation :
- [`apps/api/src/groups/lifecycle.service.ts`](../apps/api/src/groups/lifecycle.service.ts) : ordre des tours, démarrage ;
- [`apps/api/src/contributions/`](../apps/api/src/contributions/) : tableau des tours, déclaration, confirmation.

Tests : [`apps/api/test/cycles.e2e-spec.ts`](../apps/api/test/cycles.e2e-spec.ts).

Tous les points d'accès exigent `Authorization: Bearer <accessToken>`. Un non-membre reçoit `404`.

## Vue d'ensemble

```
Brouillon (président)                      Groupe actif (membres)
---------------------                      ----------------------
PATCH  /groups/:id           corriger      GET  /groups/:id/cycles             tableau des tours
PUT    /groups/:id/turn-order   ordre choisi  GET  /groups/:id/cycles/:n          détail d'un tour
POST   /groups/:id/turn-order/draw  tirage    POST /groups/:id/cycles/:n/contributions   « j'ai payé »
POST   /groups/:id/start     démarrer      POST /contributions/:id/decisions   confirmer / témoigner / contester
```

MVP : **un groupe = une rotation** (N membres → N tours, chacun reçoit une fois). Pour une nouvelle rotation, on crée un nouveau groupe.

## Préparation (président, groupe en brouillon)

### `PATCH /groups/:id` → 200

Champs modifiables, tous facultatifs : `name`, `contributionAmountMinor`, `frequency`, `startDate`, `maxMembers`. La devise et le type ne changent pas.
Erreurs : `403` pas président, `409` groupe démarré ou plus de membres que le nouveau maximum.

### `PUT /groups/:id/turn-order` → 200 (ordre choisi)

```json
{ "membershipIds": ["<tour 1>", "<tour 2>", "…"] }
```

La liste doit contenir **chaque membre actif une seule fois** (`400` sinon).
Réponse : `{ "mode": "chosen", "order": [{ "turn": 1, "membershipId", "fullName" }, …] }`.

### `POST /groups/:id/turn-order/draw` → 200 (tirage)

Réponse : `{ "mode": "draw", "algorithm": "mchango-draw-v1", "seed", "membersHash", "order": […] }`.
`409` si un tirage a déjà eu lieu pour exactement ces membres. Voir [`draw.md`](draw.md).

### `POST /groups/:id/start` → 200

- Exige au moins 2 membres, chacun avec un tour (1 à N), et une date de début qui n'est pas passée (`409` sinon).
- Crée un cycle par membre. Échéance du tour `k` = date de début + `(k − 1)` jours, semaines ou mois. En mensuel, le calcul part toujours de la date de début : 31 janvier → 28/29 février → 31 mars.
- Le tour 1 est `open`, les autres `upcoming`. Le groupe passe `active`, les codes d'invitation sont révoqués, et l'ordre des tours est figé (imposé par la base).

## Pendant la rotation

### `GET /groups/:id/cycles` → 200

```json
{
  "myMembershipId": "…",
  "cycles": [
    { "cycleNumber": 1, "dueDate": "2026-11-02", "status": "open",
      "beneficiary": { "membershipId": "…", "fullName": "Mama Furaha" },
      "confirmedCount": 1, "expectedCount": 2 }
  ]
}
```

### `GET /groups/:id/cycles/:n` → 200

Pour chaque membre qui doit payer ce tour (tous sauf le bénéficiaire) :

| `status` | Sens |
|----------|------|
| `expected` | Pas encore déclaré, échéance pas passée |
| `late` | Pas encore déclaré, échéance passée (date de Lubumbashi) |
| `declared` | Déclaré, en attente de confirmation |
| `disputed` | Contesté |
| `confirmed` | Confirmé |

Avec `contribution` (détail de la déclaration ou `null`) et `decisions` (qui a répondu, quoi, quand).

### `POST /groups/:id/cycles/:n/contributions` → 201

```json
{
  "method": "mpesa",
  "txReference": "RK45TX9QPL",
  "amountMinor": 20000,
  "offlineId": "<uuid généré par l'app>",
  "smsCheck": { "pasted": true, "format": "airtel", "amountMatches": true }
}
```

- Le payeur est l'utilisateur connecté ; le receveur est **le bénéficiaire du tour** (mode direct, imposé par la base), ou **le président** s'il collecte : ce mode a ses propres règles ([`president-collecteur.md`](president-collecteur.md)).
- `amountMinor` doit être **exactement** le montant du groupe : le paiement partiel arrive en V2.
- `mpesa`, `airtel`, `orange`, `other` : `txReference` obligatoire, 5 à 30 lettres, chiffres, `.` ou `-`. Normalisé en majuscules sans espaces. Les formats réels des opérateurs restent à vérifier sur de vrais SMS.
- `cash` : **les espèces se paient chez le président**, qui est alors le témoin sans qu'on le choisisse (`400` si `witnessMembershipId` désigne quelqu'un d'autre). S'il est lui-même le payeur ou le bénéficiaire, `witnessMembershipId` est obligatoire : un autre membre actif.
- `payerMembershipId` (espèces seulement) : le **président marque** ce qu'un membre a payé chez lui. Le payeur ou le président marque, une seule fois suffit (`409` ensuite). Marqué par le président, son « J'ai vu la remise » est enregistré en même temps ; il ne reste que le « J'ai reçu » du bénéficiaire, **que personne ne donne à sa place**. `403` pour un autre membre, ou si le président reçoit ce tour : il marquerait et confirmerait seul.
- `offlineId` : renvoyer la même déclaration (réseau coupé, nouvel essai) rend la déclaration existante avec `replayed: true`, sans doublon.
- `isLate` vaut `true` si la déclaration arrive après l'échéance.
- `smsCheck` (facultatif, mobile money) : ce que l'app a constaté sur le SMS collé. Sert au score de risque (voir plus bas).

Erreurs :
- `400` bénéficiaire qui cotise, mauvais montant, ID manquant, témoin invalide ;
- `404` tour inexistant ;
- `409` groupe non démarré ou terminé, tour clos, **ID de transaction déjà utilisé** (tous groupes confondus), déjà déclaré pour ce tour.

### `POST /contributions/:id/decisions` → 200

```json
{ "decision": "confirm" }
{ "decision": "witness" }
{ "decision": "validate" }
{ "decision": "dispute", "note": "Je n'ai rien reçu" }
{ "decision": "confirm", "riskAcknowledged": true }
{ "decision": "confirm", "riskAcknowledged": true, "receivedTxReference": "XX261023.2305.R45862" }
```

| Décision | Qui | Effet |
|----------|-----|-------|
| `confirm` | le bénéficiaire seulement, quand son tour a commencé | « J'ai reçu ». `409` si le tour est `upcoming` : le précédent doit d'abord être terminé. On peut payer en avance, et le témoin peut répondre. Il faut ensuite le président (voir plus bas) et, en espèces, le témoin. |
| `witness` | le témoin désigné, espèces seulement | « J'ai vu la remise ». |
| `validate` | le président seulement, **après** le bénéficiaire | « Je valide ». `409` si le bénéficiaire n'a pas encore confirmé. |
| `dispute` | tout membre sauf le payeur, motif obligatoire | Statut `disputed`, litige ouvert. Une confirmation ultérieure du bénéficiaire le clôt (`resolved_confirmed`). `409` pour le bénéficiaire qui a déjà dit « J'ai reçu ». |

La cotisation passe `confirmed` quand toutes les réponses demandées sont là :

- le bénéficiaire, toujours : **le président s'ajoute à lui, il ne le remplace jamais** ;
- le témoin, en espèces ;
- le président, **sauf s'il a déjà sa part dans ce paiement** (payeur, bénéficiaire ou témoin désigné) : une même personne ne répond pas deux fois.

La base impose ces règles elle-même (`db/032_president_validation.sql`). Tant que le président n'a pas validé, le tour ne se termine pas : un président absent retarde le tour.

### `GET /groups/:id/payments-to-confirm` (président)

Rubrique « Paiements à confirmer » : les paiements déclarés et pas encore confirmés, tous tours confondus. `403` pour un autre membre, `404` pour un non-membre.

- `myAction` : ce que le président peut faire maintenant, `confirm` (c'est son tour), `witness`, `validate`, ou `null` ;
- `waitingFor` : les noms des autres dont on attend la réponse.

`started` vaut `false` quand le tour n'a pas encore commencé. Un seul tour est `open` à la fois.

### `GET /me/payments-to-verify` (tout membre)

Page « À vérifier », dans le **menu du bas** (avec le nombre de réponses attendues) : les paiements qui attendent **la réponse de la personne connectée**, toutes tontines confondues. Chacun ne voit que ce qui dépend de lui ; le payeur, qui attend, ne voit rien.

- `kind` : `contribution`, ou `presidentFee` (la part du président, qu'il confirme avoir reçue) ;
- `myAction` : `confirm` (bénéficiaire, tour commencé), `witness` (témoin désigné), `validate` (président, après le bénéficiaire) ; jamais `null` ;
- `groupId`, `groupName`, `currency`, puis les mêmes champs que la rubrique du président, sans `waitingFor`.

L'app dit quoi regarder avant de répondre : son compte Mobile Money ou l'argent en main. La réponse se donne **sur place**, en deux boutons : « Non » / « Oui, j'ai reçu » (bénéficiaire), « Non » / « Oui, j'ai vu » (témoin), « Voir le tour » / « Je valide » (président). Les vérifications d'un paiement inhabituel sont les mêmes que sur la page du tour, et « Non » demande toujours une raison. La page reste dans le menu quand elle est vide.

Dans le détail d'un tour, `awaitingPresident` vaut `true` quand il ne manque plus que lui (et, en espèces, le témoin).

Réponse : la cotisation, plus `cycleStatus` (`open` ou `completed`) quand elle vient d'être confirmée.
Quand tous les payeurs d'un tour sont confirmés, le tour passe `completed` et le suivant `open`. Après le dernier tour, le groupe passe `closed`. Tant qu'un payeur n'a rien déclaré, la page du bénéficiaire explique que « J'ai reçu » apparaît après « J'ai payé ». L'app montre alors, sur le tour terminé, « Prochain à recevoir » : photo, nom et numéro du tour qui vient de s'ouvrir (mobile et web) ; rien après le dernier tour.

Erreurs : `403` mauvaise personne, `409` déjà répondu ou cotisation déjà confirmée, ou vérification de risque manquante (`code: "risk_check_required"`, `level`).

## Contrôle anti-fraude en couches

Aucune couche ne bloque tout ; ensemble, elles rendent la fraude coûteuse et visible. Rien ne touche à l'argent : Mchango ne bloque que le bouton « J'ai reçu ».

### Couche 1 : contrôles sur le SMS collé (téléphone du payeur)

| Contrôle | Fait | Effet |
|----------|------|-------|
| Type d'opération | oui | Un SMS de retrait ou d'argent reçu est refusé d'office. |
| Forme du SMS | oui | Airtel (`Trans ID:`/`TID:`) ou « Référence de la transaction » reconnus ; une autre forme est signalée (« forme inhabituelle »). |
| Montant | oui | Comparé à la cotisation ; écart signalé. |
| Date de l'opération | oui | Lue dans l'ID Airtel (AAMMJJ) ou dans le texte (« le 02-08-2026 ») ; plus de 3 jours : « vieux SMS ». |
| ID jamais vu (anti-rejeu) | oui, serveur | Un ID déjà utilisé est refusé ; un ID présenté puis rejeté compte dans le score. |
| Expéditeur | en partie | Lu tout seul (Android) : les SMS venant d'un numéro de personne sont écartés, mais un nom d'expéditeur peut être imité. Collé : le texte ne dit pas qui l'a envoyé. |
| Métadonnées Android (heure de réception, canal) | **non** | Même raison. |
| Numéro de l'émetteur | **non** | Les formats d'SMS d'envoi ne sont pas encore confirmés ; à ajouter avec de vrais exemples. |

Ce que l'app constate part avec la déclaration (`smsCheck`). C'est **déclaratif** : une app modifiée peut mentir. Ces signaux ne font donc qu'**ajouter** des points ; les signaux les plus lourds sont calculés par le serveur.

### Couche 2 : score de risque par déclaration (serveur)

Calculé une fois à la déclaration (`apps/api/src/contributions/risk.ts`, table `contribution_risk`) :

| Raison | Points |
|--------|--------|
| ID déjà présenté puis rejeté | 60 |
| Date de l'ID Airtel à plus de 3 jours de la déclaration | 40 |
| SMS collé sans le montant de la cotisation | 30 |
| Payeur avec des déclarations rejetées (90 jours, toutes tontines) | 30 |
| Contestations contre le payeur (90 jours, ouvertes ou rejetées) | 25 |
| 3 déclarations ou plus du même membre en 30 minutes | 25 |
| SMS de forme inconnue | 15 |
| ID tapé à la main (mobile money) | 10 |
| Premier paiement du membre dans la tontine | 10 |
| Déclaré plus de 14 jours après l'échéance | 10 |

| Niveau | Score | Ce que le bénéficiaire doit faire |
|--------|-------|-----------------------------------|
| Vert | < 30 | Confirmer normalement. |
| Orange | 30 à 59 | Cocher « J'ai vérifié : l'argent est bien arrivé » (`riskAcknowledged`). |
| Rouge | ≥ 60 | Mobile money : en plus, coller le SMS de l'argent reçu ; son ID doit être celui déclaré (`receivedTxReference`). Espèces : cocher, comme l'orange. |

- **Qui voit quoi :** le niveau et les raisons, dans `GET /groups/:id/cycles/:n`, sont donnés au bénéficiaire et au témoin seulement (`contribution.risk`), jamais au payeur : il apprendrait quelles règles l'ont signalé. Le score reste hors de la chaîne de journal du groupe ; la vérification faite par le bénéficiaire est journalisée dans la chaîne globale (`contribution.risk_checked`).
- **Équipe :** les déclarations orange et rouges des 30 derniers jours sont dans « Alertes » ; l'agent IA reçoit aussi le niveau de chaque cotisation.
- **Consigne au bénéficiaire**, affichée à l'orange et au rouge : ne jamais confirmer sous la pression (« donne-moi vite… »), vérifier son solde.
- **Écarté pour une tontine :** « montant inhabituellement élevé » (le montant est fixé par le groupe et vérifié à la déclaration).
- Les points et seuils sont des premiers réglages : à ajuster avec les vrais usages du pilote.

## SMS lu tout seul (Android)

Pour que chacun puisse déclarer, même sans savoir lire ni taper un numéro de transaction :

- **Payeur** : après avoir payé, il revient dans Mchango. L'app trouve le SMS de l'opérateur (3 derniers jours, bon montant, jamais un envoi vers un autre numéro que celui du bénéficiaire) et montre « Paiement trouvé ». Un seul geste : « Oui, c'est ça ». Vaut aussi pour la part du président et le paiement à une boutique.
- **Bénéficiaire** (et président pour sa part, et boutique) : l'app cherche dans les 31 derniers jours le SMS d'argent reçu qui porte le même numéro de transaction, et le dit. **Elle ne confirme jamais** : la personne appuie elle-même sur « J'ai reçu ».
- **Accord** : la permission `READ_SMS` est demandée seulement sur ces écrans, après une explication qu'on peut écouter. Un refus laisse « Coller le SMS » et la saisie à la main.
- **Vie privée** : `SmsReader.kt` écarte les SMS envoyés par des numéros de personnes et ceux sans montant. Le texte n'est ni envoyé ni gardé ; seuls l'ID, le moyen et la concordance du montant partent (`smsCheck`, comme un SMS collé).
- **Web et iPhone** : la lecture y est impossible. Le web a un bouton « Coller le SMS », puis le même « Oui, c'est ça ».
- **Espèces** : aucun SMS n'existe ; le président ou le payeur marque le paiement.

**À vérifier avant la publication** : Google Play n'accorde `READ_SMS` qu'après une déclaration, et peut la refuser ; les noms d'expéditeurs et les textes réels de M-Pesa et d'Orange Money ; que l'envoi et la réception portent bien le même ID chez chaque opérateur.

## SMS de confirmation collé

Quand la lecture automatique est refusée ou impossible :

- **Payeur, « Coller le SMS de confirmation »** : il copie le SMS de son opérateur et l'app en tire l'ID (champ rempli), propose le moyen de paiement et compare le montant à la cotisation. Un SMS de **retrait** chez un agent ou d'argent **reçu** est refusé.
- **Bénéficiaire, « Vérifier avec mon SMS »** : il copie le SMS de l'argent reçu et l'app compare l'ID et le montant à la déclaration. C'est une aide avant de confirmer, pas une confirmation automatique.
- **Formats reconnus** (`apps/mobile/lib/sms/operator_sms.dart`) : Airtel Money (`Trans ID:` / `TID:` + `XX261023.2305.R45862`), et « Reference de la transaction: » (opérateur à confirmer), avec un repli générique (`ID:`, `Ref:`). Montants en USD ou CDF, virgule ou point décimal. Le solde est ignoré.
- **Vie privée :** le SMS est lu sur le téléphone, seuls l'ID et le montant servent, le texte n'est ni envoyé ni gardé.
- **Limite :** un texte collé peut être inventé. La preuve reste la confirmation par le bénéficiaire.

Les formats exacts de M-Pesa et d'Orange Money sont aussi à confirmer avec de vrais SMS d'envoi.

## Mon carnet (`GET /me/carnet`)

Résumé personnel, toutes tontines confondues, pour le membre connecté :

- `totals` : par devise (les francs et les dollars ne s'additionnent pas), le total **versé** et le total **reçu**, en comptant seulement les paiements **confirmés** par le bénéficiaire ;
- `upcoming` : les prochaines étapes, par date. `pay` est le premier tour non payé de chaque tontine en cours, avec le bénéficiaire et `late` si l'échéance est passée. `receive` est mon tour, avec le montant attendu (cotisation × membres moins un) ; `counterpartPhoto` est l'adresse de la photo de qui reçoit (null si c'est mon tour, ou sans photo) ;
- `groups` : par tontine, mon tour, versé et reçu (nombre et montant), déclarations en attente de confirmation ; `openTurn` : le tour en cours, combien ont payé (confirmé) sur combien, ou null.

Ce sont des montants constatés entre membres, pas un solde : Mchango ne détient aucun fonds.

### Menu du bas et accueil (mobile et web)

Cinq pages, toujours au même endroit : **Accueil**, **Tontines** (toutes, avec le tri par statut à partir de quatre), **À vérifier**, **Carnet**, **Moi** (photo, langue, attestation, avis, empreinte, verrouillage, déconnexion). Sur Android, « retour » ramène à l'accueil.

L'accueil montre l'essentiel :

1. le **prochain paiement** ou mon tour : la date, le montant en grand, la photo et le nom de qui reçoit, la tontine. « J'ai payé » ouvre directement la déclaration de ce tour ;
2. **trois tontines** au plus, puis « Tout voir ». En cours : « 1 sur 3 ont payé », un anneau rempli d'autant, et la date de mon tour. Sinon : mise, rythme et statut. Une étoile si j'en suis le président ;
3. trois **raccourcis** : Rejoindre, Créer, Achats.

Les totaux versés et reçus sont dans **Carnet**, sans les devises qui n'ont aucun mouvement.

### Page d'une tontine

Trois onglets : **Tour** (en préparation : **Préparation**), **Membres**, **Infos**.

- **Tour** : la photo de qui reçoit dans un anneau, la date, le montant, un segment par payeur (payé, à vérifier, en attente ; le détail est écrit), puis une carte par paiement avec ses boutons. « J'ai payé » reste **fixé en bas** tant que je n'ai pas déclaré. La rubrique du président « Paiements à confirmer » ne répète pas les paiements du tour affiché : leurs boutons sont juste au-dessus.
- **Membres** : chaque personne une fois, avec son tour et son score ([scores.md](scores.md)).
- **Infos** : règles, historique, tontines connectées, échange de tour, achats et objectif.

L'écran « J'ai payé » montre à qui, combien et son **numéro à copier**, puis les moyens de paiement, sans choix fait d'avance.

## Journal (chaîne du groupe)

`groups.update`, `memberships.update` (ordre), `group.turn_order_set` (mode, ordre ; graine et empreinte pour un tirage), `cycles.insert`, `contributions.insert/update`, `confirmations.insert`, `disputes.insert/update`. Chaque événement porte son auteur.

## Pas encore fait

- Litige qui se termine par un rejet, puis nouvelle déclaration du payeur (la base l'autorise, l'API pas encore).
- Médiation par le président ou l'équipe.
- Paiement partiel, pénalités de retard (V2).
- Reçus avec QR code (semaine 3).
