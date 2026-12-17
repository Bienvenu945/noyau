---
name: tests
description: Écrire des tests fiables. Utiliser avant d'implémenter une règle métier, quand on écrit ou modifie un fichier dans tests/, ou quand un test échoue.
---
# Tests

- Écrire le test d'abord et le voir échouer pour la bonne raison.
- Valeurs attendues calculées à part et écrites en clair, jamais recalculées avec la logique testée.
- Un comportement par test ; le nom dit la règle : `test_une_dette_non_payee_ne_change_pas_le_solde`.
- Couvrir le cas normal, les limites et les refus (avec le type d'erreur).
- Jeu commun : deux organisations de secteurs différents.
- Horloge et identifiants injectés, pas cachés dans le métier.
- Les mêmes tests de contrat tournent sur la mémoire puis sur MariaDB.
- Si Hypothesis est installé, tester les invariants du journal sur des suites d'opérations aléatoires.

## Quand un test échoue
1. Le reproduire seul.
2. Trouver la cause avant de corriger.
3. Corriger le code. Si le test a tort, montrer le calcul et demander avant de le changer.

Interdit : `skip`, `xfail`, assertion affaiblie, exception avalée, cas écrit exprès pour le test.
