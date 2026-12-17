---
name: argent
description: Règles de calcul financier. Utiliser dès qu'on touche aux montants, devises, comptes, mouvements, soldes, recettes, dépenses, dettes, créances, règlements, virements ou change, y compris dans les tests, la base et l'API.
---
# Argent et journal

## Montants
- `Money(montant: Decimal, devise: str)` immuable, code ISO 4217.
- Construire depuis `str` ou `int`. Refuser `float`, `bool`, `NaN` et `Infinity`.
- Les décimales dépendent de la devise (USD, CDF : 2 ; XAF, XOF, JPY : 0 ; KWD : 3). Une saisie trop précise est refusée, jamais arrondie en silence.
- Arrondir seulement un résultat de calcul, avec un mode explicite. Une répartition redonne exactement le total.
- Additionner ou comparer deux devises lève une erreur.

## Journal
- Un mouvement : organisation, compte, sens, montant strictement positif, date métier, horodatage UTC, statut, source, `annule_id`.
- Brouillon puis validé. Un mouvement validé ne change plus et ne se supprime pas.
- Correction : mouvement inverse lié, motivé, daté du jour. Une seule annulation par mouvement ; une annulation ne s'annule pas, on ressaisit.
- L'ouverture est un mouvement daté, compté une seule fois.
- Solde = somme signée de **tous** les mouvements validés, originaux annulés et inverses compris. Exclure les annulés compte la correction deux fois.
- Le solde se calcule ; aucune colonne « solde » modifiable.
- Virement : deux jambes de même devise, enregistrées ensemble ou pas du tout.
- Change : les deux montants sont saisis et le taux conservé.

## Obligations
- Reste = principal − règlements validés, les règlements annulés étant neutralisés.
- Un trop-perçu est refusé.
- La nature (recette, dépense, emprunt, prêt) décide si un règlement est une recette, une dépense ou aucun des deux.

## Invariants à tester
- après toute suite d'opérations, le solde égale la somme signée des mouvements validés ;
- annuler un mouvement rend le solde d'avant ;
- un virement ne change pas le total par devise ;
- un brouillon ne change rien.
