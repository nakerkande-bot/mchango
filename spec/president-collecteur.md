# Payer sur le numéro du président (un ou deux)

> Version 0.6 — 1er janvier 2027 — **tout est construit et testé : base, serveur, écrans des membres (mobile et web) avec le reçu de remise, et litiges de remise dans le back-office. Restent l'essai avec un groupe du pilote et l'avis du juriste.**

Aujourd'hui, chaque membre paie directement la personne dont c'est le tour. Certains groupes préfèrent que **le président collecte** : tout le monde verse sur son numéro Mobile Money (il peut en donner deux), puis il remet la somme à la personne dont c'est le tour.

> **Mchango ne touche jamais cet argent.** Il va des membres au président, puis du président au bénéficiaire, hors de Mchango, qui enregistre seulement ce que chacun déclare et confirme. Il n'affiche ni solde ni cagnotte. Mode **à montrer au juriste avant l'ouverture au public** : une personne y garde l'argent des autres pendant un moment.

## Deux façons de payer, au choix du président

| | Paiement direct (par défaut) | Le président collecte |
|---|---|---|
| Les membres paient | la personne dont c'est le tour | le numéro du président, ou l'un des deux |
| « J'ai reçu » de chaque paiement | le bénéficiaire | le président |
| Remise de la somme | sans objet | le président déclare, **le bénéficiaire confirme** |
| Risque | faible : pas d'intermédiaire | plus élevé : l'argent passe par une personne |

- Le choix se fait **à la création**. Il peut changer pendant la préparation, et plus après le démarrage.
- Les tontines déjà créées restent en paiement direct.
- Une tontine relancée ([`relance.md`](relance.md)) garde sa façon de payer ; le président confirme de nouveau ses numéros, et chacun signe.

## Le ou les numéros

- Le président donne **un numéro, ou deux** sur **deux opérateurs différents** (décidé le 31 décembre 2026 : un seul suffit). Le membre choisit comme moyen de paiement l'opérateur du numéro sur lequel il a payé. L'app conseille le deuxième : il sert de secours. Pour chacun : l'opérateur, le numéro et le **nom inscrit sur le compte**, que le membre compare à ce que son téléphone affiche avant d'envoyer.
- Ils font partie du **règlement signé** : les changer pendant la préparation annule les signatures ([`groups.md`](groups.md)).
- Ils sont **figés au démarrage**, comme la part du président. Sinon, quelqu'un qui prend le compte du président pourrait détourner tous les paiements. Seule exception : le numéro perdu, ci-dessous.

### Numéro perdu après le démarrage

1. Le président déclare le numéro perdu, avec son PIN (vérifié sur le téléphone, comme pour signer le règlement : [`groups.md`](groups.md)). Il est **retiré tout de suite** : personne ne peut plus payer dessus. S'il y a un deuxième numéro, on continue avec lui.
2. Il peut proposer un nouveau numéro. Chaque membre voit l'ancien (masqué), le nouveau et le nom du compte, avec : « Appelez {président} avant d'accepter. Un voleur pourrait proposer son propre numéro. » Pour accepter, il coche d'abord « J'ai appelé {président} : c'est bien son numéro ». La demande est aussi en haut de l'onglet « Tour ».
3. Le nouveau numéro sert dès que **plus de la moitié des autres membres** l'ont accepté (décidé le 31 décembre 2026). Le président ne compte pas : il ne vote pas pour lui-même. Exemple : 5 membres, donc 4 autres, il faut 3 accords.
4. En attendant, on peut payer en espèces. Un membre qui n'a pas accepté voit l'avertissement au moment de payer.
5. Une seule proposition à la fois, et un seul remplacement par numéro perdu. Un numéro déclaré perdu ne peut pas être reproposé. Un membre peut refuser ; si la majorité ne peut plus être atteinte, la proposition est annulée.

Tout est dans le journal du groupe, numéros masqués : perte, proposition, accords, refus, remplacement.

### Qui voit quel numéro (quand le président collecte)

| Numéro | Visible par |
|---|---|
| Le ou les numéros de collecte | les membres de la tontine |
| Les mêmes, dans l'aperçu avant de rejoindre | masqués (`+24399****67`) : un code d'invitation peut circuler |
| Le numéro du bénéficiaire du tour | lui-même et le président, pour la remise |
| Le numéro des autres membres | personne d'autre dans la tontine |

En **paiement direct**, rien ne change : les membres d'une tontine voient les numéros les uns des autres ([`groups.md`](groups.md)). Décidé le 31 décembre 2026.

Quand le président collecte, le **serveur** n'envoie pas les numéros cachés : les masquer à l'écran ne suffit pas. Le journal du groupe ne contient que des numéros masqués.

## Un tour, étape par étape

Exemple : 5 membres, 20 000 FC chacun. Joseph est le président, c'est le tour de Marie.

1. Paul, Aline et Sarah envoient chacun 20 000 FC sur le numéro de Joseph (ou l'un des deux) et disent **« J'ai payé »**.
2. Joseph regarde son compte et dit **« J'ai reçu »** pour chacun.
3. Joseph ajoute sa propre part, 20 000 FC. Il ne se paie pas lui-même : elle est comprise dans la remise.
4. Joseph envoie **80 000 FC** à Marie et dit **« J'ai remis »**.
5. Marie dit **« J'ai reçu »**. Le tour est terminé et le suivant s'ouvre.

### Règles

- **Le tour ne se termine que si le bénéficiaire confirme la somme.** Personne ne le fait à sa place, ni le président ni l'équipe.
- La remise se fait **en une fois**, quand tous les paiements du tour sont confirmés par le président. Si un membre ne paie pas, **le président attend tout le monde** (décidé le 31 décembre 2026) : le groupe voit qui manque, et le bénéficiaire sait pourquoi il attend.
- Montant de la remise = cotisation × (nombre de membres − 1), exactement. La base le vérifie.
- **Au tour du président**, il n'y a pas de remise : ses « J'ai reçu » suffisent, comme en paiement direct.
- **« Je valide » du président n'existe pas ici** : il a déjà confirmé chaque paiement.
- **Payer en avance** : le président peut confirmer un paiement dès qu'il le reçoit. La remise, elle, attend que le tour ait commencé.
- **Un numéro de transaction ne sert qu'une fois** : cotisations, remises et parts du président confondues.
- **Espèces** : possible, en main propre au président. Un autre membre est témoin, car le président reçoit. Le président ne peut pas marquer le paiement à la place du membre : il le déclarerait et le confirmerait seul.
- **Part du président** ([`president-fee.md`](president-fee.md)) : inchangée. Il remet la somme **entière**, puis le bénéficiaire lui paie sa part. Il ne la retient jamais lui-même.
- **Score** ([`scores.md`](scores.md)) : un membre qui a payé à temps n'est jamais pénalisé par une remise en retard.

## Quand quelque chose ne va pas

| Situation | Ce qui se passe |
|---|---|
| Le président ne répond pas à « J'ai payé » | Après 48 h, le membre peut signaler le paiement : litige ouvert, visible du groupe |
| Le président dit ne pas avoir reçu | Il conteste avec un motif ; litige ouvert |
| Tout est confirmé, mais rien n'est remis | Après 48 h, le groupe voit « Remise en retard » et depuis quand |
| Le bénéficiaire dit ne pas avoir reçu la remise | Il conteste avec un motif ; le tour reste ouvert |
| Le compte du président est bloqué par l'équipe | Ses numéros de collecte disparaissent, plus personne ne peut déclarer un paiement sur eux |

L'équipe voit ces litiges dans le back-office. Elle ne peut **ni rembourser ni confirmer** : Mchango n'a pas l'argent. Sur une remise contestée, elle donne seulement un avis, visible du groupe ; le litige se ferme quand le bénéficiaire dit « J'ai reçu ».

## Ce que l'app dit

- **À la création**, sous ce choix : « L'argent passera par vous. Vous devrez le remettre à chaque tour, et tout le groupe verra si c'est fait. »
- **Avant de rejoindre et avant de signer**, pour chaque membre : « L'argent passe par {président}. S'il ne le remet pas, Mchango ne peut pas le rembourser. » Le président, lui, relit sa propre obligation, celle de la création. Le règlement montre le ou les numéros, l'opérateur et le nom du compte.
- **Tontine relancée sans numéro** : personne ne peut signer. Le président lit « Touchez « Modifier la tontine » et donnez votre numéro Mobile Money », les autres « Le règlement pourra être signé quand le président aura donné son numéro Mobile Money. »
- **Au moment de payer** : le ou les numéros avec opérateur et nom du compte, un bouton « Copier » pour chacun, et « Vérifiez le nom avant d'envoyer. »
- **Sur la page du tour**, pour tous : « 3 paiements reçus sur 3 », puis « Remise à Marie : pas encore », « déclarée le… » ou « confirmée le… ». Un nombre de paiements, jamais un solde.
- **Rappel SMS** ([`reminders.md`](reminders.md)) : il donne le nom du président et son ou ses numéros, en un seul SMS.
- **Reçus** ([`receipts.md`](receipts.md)) : un reçu par paiement (« reçu par Joseph, pour le tour de Marie ») et un reçu de remise.

Mobile et web ensemble ; français, swahili, lingala et anglais.

## API

| Méthode | Chemin | Qui | Effet |
|---|---|---|---|
| `POST`, `PATCH` | `/groups`, `/groups/:id` | président, avant le démarrage | `payoutMode` : `direct_to_beneficiary` ou `president` ; `collectionAccounts` : un ou deux `{ operator, phone, holderName }`, obligatoires avec `president` et refusés sinon |
| `GET` | `/groups/:id` | membre | `collectionAccounts` (avec `acceptedByMe` pour un numéro de remplacement, `null` sinon), `lostCollectionAccounts` (masqués), `collectionNumbersMissing` (numéros perdus pas encore remplacés), `collectionProposal` (accords reçus et nécessaires) ; `phone` des membres vaut `null` quand il est caché |
| `GET` | `/groups/:id/cycles/:n` | membre | `receiverMembershipId` et `remittance` : montant, `ready`, `readySince`, `late`, et la remise déclarée (`null` en paiement direct et au tour du président) |
| `GET` | `/me/payments-to-verify` | bénéficiaire | la remise à confirmer : `kind: "remittance"` |
| `POST` | `/groups/:id/cycles/:n/contributions` | payeur | ajoute `collectionAccountId` pour le mobile money ; le receveur est le président |
| `POST` | `/contributions/:id/decisions` | président | `confirm` ou `dispute` |
| `POST` | `/contributions/:id/report` | payeur, après 48 h sans réponse | `{ note }` : ouvre un litige, motif obligatoire |
| `POST` | `/groups/:id/cycles/:n/remittance` | président | `{ method, txReference?, offlineId }` → 201 ; rejouable avec le même `offlineId` |
| `POST` | `/groups/:id/collection-accounts/:accountId/lost` | président | retire le numéro tout de suite |
| `POST` | `/groups/:id/collection-account-proposals` | président, après une perte | propose `{ operator, phone, holderName }` |
| `POST` | `/collection-account-proposals/:id/decisions` | les autres membres | `accept` ou `refuse`, une fois chacun |
| `GET` | `/remittances/:id/receipt` | membre, après « J'ai reçu » | le reçu de la remise ([`receipts.md`](receipts.md)) |
| `POST` | `/remittances/:id/decisions` | bénéficiaire du tour | `confirm`, ou `dispute` avec un motif |

Erreurs : `400` montant, opérateur ou numéros invalides ; `403` mauvaise personne ; `404` non-membre ; `409` mauvais moment, déjà fait, ou transaction déjà utilisée.

## Base et journal

- Le mode `treasurer` existe dans `db/001_schema.sql` mais n'a jamais servi. `db/035` ajoute le mode `president` ; `db/036` ajoute les numéros de collecte, les propositions, les accords et les remises ; `db/037` ajoute le numéro de reçu d'une remise et son litige.
- Une remise contestée n'est pas rejetée : elle attend le « J'ai reçu » du bénéficiaire. Le président ne peut donc pas en déclarer une deuxième.
- La base impose elle-même : receveur = président dans ce mode, numéros figés au démarrage (sauf remplacement accepté par la majorité), montant exact, une seule remise en cours par tour, pas de fin de tour sans la confirmation du bénéficiaire.
- Le règlement signé contient les numéros : `mchango-terms-v2`, pour ce mode seulement, avec la clé `collection_accounts` (`[opérateur, numéro, nom]`, triés par opérateur). Les règlements déjà signés gardent la leur.
- Journal, dans la même transaction : numéros choisis (masqués), paiement signalé, remise déclarée, confirmée ou contestée.

## Tests attendus

Chaque règle, et chaque refus :

- créer avec un ou deux numéros ; refus avec zéro, trois, ou deux fois le même opérateur ; changer un numéro après le démarrage ;
- un membre ne reçoit jamais le numéro d'un autre membre, même en lisant la réponse du serveur ;
- confirmer un paiement sans être le président ; confirmer une remise sans être le bénéficiaire (président et équipe compris) ;
- remettre trop tôt, deux fois, ou avec une transaction déjà utilisée ;
- numéro perdu : payer dessus après la perte, vote du président, vote en double, majorité juste atteinte et juste manquée ;
- tour du président, paiement en avance, espèces avec témoin, signalement avant et après 48 h ;
- une tontine en paiement direct fonctionne exactement comme avant, numéros visibles compris.

## Ordre de construction

1. ~~Base et serveur, avec les tests.~~ Fait, y compris ce qui aurait montré un numéro caché : le rappel SMS donne le président et ses numéros, et le reçu ne montre que son propre numéro.
2. ~~Création, règlement et signature (mobile et web).~~ Fait : la création pose une question de plus, « À qui va l'argent ? ».
3. ~~Payer, confirmer, remettre (mobile et web).~~ Fait, avec le signalement après 48 h, « À vérifier », l'historique, et le reçu qui dit que le président a reçu et pour le tour de qui.
4. ~~Numéro perdu : le déclarer, en proposer un autre, l'accepter (mobile et web).~~ Fait.
5. ~~Reçu de remise, litiges de remise dans le back-office.~~ Fait.
6. Essai avec un groupe du pilote, puis avis du juriste.
