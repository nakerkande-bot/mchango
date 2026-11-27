# Modèle économique — Mchango SAS

> Brouillon du 27 novembre 2026. Les décisions viennent de `docs/plan-achats-groupes.md` et des statuts de Mchango SAS (projet non signé, RCCM en cours). Les chiffres sont des **hypothèses à mesurer pendant le pilote**, pas des engagements. Les points juridiques sont à faire valider par un avocat ou un notaire OHADA à Lubumbashi.

## 1. Promesse et principe

- **Promesse** : « Avec ton groupe, achète moins cher ».
- **Principe intangible** : Mchango ne détient, ne transfère et ne garantit aucun fonds. Le commerçant encaisse lui-même, en boutique, au retrait.
- **Mécanique** : offres à paliers ; le prix final est celui du palier atteint à la date de fin ; sous le seuil minimum, l'offre est annulée et personne ne paie.
- **Deux services dans un groupe** : achats groupés et suivi du likelemba (sans maniement de fonds).

## 2. Qui paie quoi

| Acteur | Ce qu'il gagne | Paie Mchango ? |
|---|---|---|
| Membre (acheteur) | Un prix plus bas | **Non** : public à faible revenu, la gratuité sert la croissance |
| Commerçant | Volume garanti, sans publicité | **Oui** (sources 1 et 2) |
| Organisation (église, association, syndicat, coopérative) | Gestion de ses groupes, rapports | **Oui** (source 3) |
| Partenaire agréé (microcrédit, assurance) | Accès à des clients | Plus tard (source 4) |

## 3. Sources de revenu

### 3.1 Commission sur les ventes groupées (revenu principal)

- Hypothèse de départ : **2 à 5 % du prix payé**, due par le commerçant sur les retraits confirmés.
- Mchango n'encaisse pas : la commission est **facturée au commerçant chaque mois**, à partir des retraits confirmés dans le journal (le calcul se fait depuis la base, pas de saisie à la main).
- Un **accord écrit par offre** désigne Mchango SAS comme partie et fixe le taux. Il porte aussi l'engagement de tenir le prix.

### 3.2 Abonnement et mise en avant pour les boutiques

- Offre en tête de liste, offre vedette, statistiques de ventes.
- Revenu stable, indépendant du volume. À proposer après la commission, quand les boutiques voient la valeur.

### 3.3 Offre B2B

- Églises, associations, syndicats, coopératives : rapports PDF, facturation, administration de plusieurs groupes (prévu en V2 dans `docs/architecture.md`).
- C'est le segment qui a les moyens de payer ; à tester dès le pilote.

### 3.4 Plus tard : produits financiers via partenaires agréés

- Microcrédit et assurance, **uniquement** via des partenaires agréés (V3). Mchango reste apporteur technique.
- Toute commission est à valider juridiquement avant d'y toucher.

## 4. Ordre de lancement

1. **Pilote** (2 boutiques : Lubumbashi, Kinshasa-Matete) : commission seule, sans abonnement, pour apprendre le taux acceptable.
2. **Après le pilote** : abonnement et mise en avant.
3. **V2** : offre B2B.
4. **V3** : partenaires financiers.

## 5. Ordre de grandeur (hypothèse)

| Hypothèse | Valeur |
|---|---|
| Membres actifs | 1 000 |
| Commande moyenne par mois et par membre | 20 000 FC |
| Volume mensuel | 20 M FC |
| Commission | 3 % |
| **Revenu mensuel** | **600 000 FC** |

Cela couvre l'hébergement et les SMS, mais pas une équipe. La viabilité demande beaucoup de commerçants et le B2B, pas seulement des membres. Le coût par SMS (codes à usage unique, rappels) est à mesurer tôt : il pèse directement sur la marge.

## 6. À mesurer pendant le pilote

1. Le taux de commission que les commerçants acceptent pour une vente garantie.
2. La part des offres qui atteignent leur seuil, et le volume moyen par offre.
3. La part des commandes réservées qui sont réellement retirées (les non-retraits).
4. Le coût par membre actif (SMS, hébergement).
5. La disposition à payer des organisations (B2B).

## 7. Points juridiques et statutaires à traiter avant la facturation

Sources : statuts de Mchango SAS (projet).

1. **Immatriculation** : la société n'a la personnalité morale qu'à l'immatriculation au RCCM (art. 30). Pas de facturation avant. Les statuts ont encore le lieu et la date en blanc, et ne sont pas signés.
2. **Objet social (art. 3)** : « plateforme de commerce groupé et services numériques aux commerçants ». Cela couvre la commission et l'abonnement. **Le likelemba n'y figure pas** : l'ajouter, ou le présenter comme un simple suivi de groupe sans fonds, après avis juridique.
3. **Statut d'intermédiaire commercial et protection du consommateur** : à faire vérifier, comme le prévoit `docs/plan-achats-groupes.md` (§7).
4. **Blocage à 50/50** : l'unanimité est exigée pour modifier les statuts, faire entrer un associé ou un investisseur, nommer ou révoquer le Président (art. 22). Le Président étant associé, il ne peut pas être révoqué sans son propre accord. À traiter dans le pacte d'associés.
5. **Pacte d'associés** : cité aux art. 11, 14, 15, 17 et 29 (double signature au-dessus de 500 USD, acquisition progressive, promesses de vente, médiation), mais **pas encore rédigé**.
6. **Seuils de décision (art. 17)** : accord écrit de tous les associés pour tout engagement ou dépense au-dessus de 1 000 USD, et pour toute demande d'agrément ou d'autorisation réglementaire.
7. **Accord commerçant** : modèle d'accord écrit par offre (taux, tenue du prix, délai de retrait, no-show) à faire rédiger.

## 8. Questions ouvertes

- Quel taux de commission est acceptable, et varie-t-il selon la catégorie de produit ?
- Comment recevoir la commission sans encaisser pour le commerçant : facture mensuelle réglée en mobile money, ou autre ?
- Y a-t-il une pénalité pour un non-retrait ? Le plan retient « non » à ce stade, **à confirmer**.
- Faut-il modifier l'objet social avant de lancer la tontine auprès du public ?
