# 0004 — Modèle V0.4 : recettes, dépenses, dettes et créances

## Contexte
La vague V0.4 complète le module `finances` avec les catégories d'opérations, les recettes encaissées, les dépenses payées, les obligations (recettes attendues, dépenses non payées, emprunts, prêts), les règlements partiels ou totaux sans trop-perçu et une démo CLI chiffrée.

## Décisions
- **Catégories typées par organisation** : `CategorieOperation` est typée (`recette` ou `depense`) avec unicité `(organisationId, type, nom)`. Une catégorie désactivée ou de mauvais type est refusée pour toute nouvelle opération ou obligation.
- **Séparation flux de trésorerie / opérations** : conformément au tableau de la section 4 de `ROADMAP.md`, seuls les encaissements/décaissements de nature `recette` ou `depense` (directs ou par règlement d'obligation) créent une `OperationFinanciere`. Les emprunts reçus/remboursés et prêts accordés/récupérés créent des mouvements de trésorerie sans jamais gonfler les recettes ni les dépenses.
- **Règlements et reste dû calculé** : `resteDu = principal - somme(règlements validés)`. Tout règlement supérieur au reste dû est refusé (`ValidationError`). Si le mouvement d'un règlement est contre-écrit, le règlement est neutralisé dans le calcul du reste dû et l'opération générée est neutralisée dans `calculerTotauxOperations`.
- **Démo CLI TypeScript (`npm run demo`)** : le projet ayant migré vers Node.js / TypeScript en V0.0, la démo est exposée via `src/noyau/cli/demo.ts` et `npm run demo`.
