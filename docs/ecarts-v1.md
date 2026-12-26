# Document de décision V1 : ce que Mchango fait déjà, ce qui manque

> 22 décembre 2026. Comparaison du document de décision des fondateurs (F1 à F16) avec le code de cette branche.
> Ce tableau constate des écarts ; il ne tranche rien. Le document demande l'accord des deux fondateurs pour chaque décision.

| | Fonction | Dans Mchango | Manque |
|---|---|---|---|
| F1 | Compte | Numéro, code par SMS, PIN | Accord daté sur l'usage des données ; code par WhatsApp ; changement de numéro |
| F2 | Créer le cercle | Nom, montant, devise, fréquence, date, taille, type | Ville et commune du cercle |
| F3 | Règles du cercle | Règlement signé : montant, dates, ordre, part du président | Règles écrites sur les retards, avances, remplacements et litiges |
| F5 | Rappels | Un SMS la veille (le matin même si quotidien) ; fournisseur SMS à choisir | WhatsApp ; rappels à J-2 et le jour même ; relance après l'échéance |
| F7 | Confirmation | Le bénéficiaire confirme ou conteste ; le témoin en plus pour les espèces | Montant reçu différent du montant dû, avec l'écart noté |
| F8 | Litiges | Ouverts par un membre, suivis par l'équipe | Ouverture automatique après 72 h sans réponse ; qui a supporté une perte |
| F9 | Statuts et avances | Attendu, déclaré, confirmé, en retard, contesté | Avance du président et dette qui en résulte |
| F10 | Le point | **Ajouté** : vue privée du président et résumé à partager, sans nom de retardataire | Sommes dues au président pour ses avances (dépend de F9) |
| F11 | Changer de tour | Échange à deux accords ; **ajouté** : compensation déclarée | Remplacement d'un membre ; motif obligatoire quand il n'y a pas de compensation ; jours gagnés ou cédés |
| F12 | Preuves | Journal en chaîne SHA-256, reçu avec QR | Signature du serveur et identifiant d'algorithme |
| F13 | Relevé personnel | Attestation avec code et QR, durée limitée, retirable | PDF signé ; destinataire nommé |
| F14 | Attestation du cercle | Historique vérifié dans l'app | PDF signé, format à valider par un avocat |
| F15 | Relancer | **Ajouté** : mêmes règles, nouvelle signature de chacun (`spec/relance.md`) | Mesure du taux de relance dans le back-office ; rappel des litiges encore ouverts ; déplacement des retardataires dans l'ordre |
| F16 | Tableau manuel sur WhatsApp | — | Rien à coder : publication hebdomadaire par un fondateur |

F4 (engagements) et F6 (déclaration) sont couverts : les tours sont créés au démarrage, et le payeur déclare avec « J'ai payé ».

## À trancher par les deux fondateurs

1. **Qui voit les retards ?** Le document interdit toute liste publique de membres en retard. Aujourd'hui, l'écran d'un tour montre à tous les membres le statut de chacun, « En retard » compris ; seul le type « Travailleurs » le masque. Étendre ce masquage à tous les groupes est un petit changement.
2. **WhatsApp ou l'app ?** Le document prévoit un pilote principalement sur WhatsApp, sans app à installer. Mchango est une app avec des SMS. Le bot demande un compte WhatsApp Business et des modèles de messages approuvés par Meta.
3. **Espèces.** Le document applique la même règle qu'au mobile money : le bénéficiaire confirme. Mchango exige aussi un témoin.
4. **Qui autorise un échange de tour ?** Aujourd'hui, l'accord des deux membres suffit. Le document laisse la question ouverte : tous les membres, la majorité ou la présidente.
5. **Ville du pilote.** Lancement à Kinshasa dans le document ; Lubumbashi dans `docs/fonctionnement.md`.
