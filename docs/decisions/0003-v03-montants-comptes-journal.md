# 0003 — Modèle V0.3 : montants exacts (`Money`), comptes et journal

## Contexte
La vague V0.3 introduit le calcul monétaire exact multi-devises, les comptes financiers, le journal des mouvements (brouillon, validation, ouverture, contre-écriture, virement, change) et le calcul de solde à une date.

## Décisions
- **`Money` basé sur `bigint` en unités mineures** : TypeScript/JavaScript n'ayant pas de `Decimal` natif, `Money` stocke `minorUnits: bigint` avec la devise ISO 4217 et sa précision (`0` pour `XAF`/`XOF`/`JPY`..., `3` pour `KWD`/`BHD`..., `2` par défaut). Toute construction depuis un `number` non entier sûr (`float`), `NaN`, `Infinity`, `boolean` ou une chaîne trop précise est refusée (`ValidationError`), sans jamais arrondir en silence.
- **Dates métier `YYYY-MM-DD`** : `dateMetier` est une chaîne ISO date sans fuseau horaire afin d'éviter tout décalage lors du calcul de solde à une date passée.
- **Mouvements brouillon puis validés** : un brouillon n'a aucun effet sur le solde et reste modifiable ; une fois validé, un mouvement est immuable et ne peut être supprimé.
- **Contre-écriture** : annuler un mouvement validé crée un mouvement inverse lié (`annuleId`), motivé, daté du jour (`clock.now()` UTC). L'original et l'inverse restent tous deux comptés dans le solde. Une seule contre-écriture est autorisée par mouvement, et une contre-écriture ne s'annule pas.
- **Virement et change atomiques** : les deux jambes partagent un `lotId` et sont enregistrées ensemble via `enregistrerMouvementsAtomique`. Le change conserve les deux montants saisis et le taux calculé en `BigInt` sans `float`.
- **Caisse négative signalée** : une sortie validée qui rend un compte de type `caisse` négatif est autorisée mais signalée (`soldeNegatifSignale: true`) et tracée dans le journal d'audit.
