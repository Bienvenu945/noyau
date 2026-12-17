---
name: isolation
description: Cloisonnement entre organisations et permissions. Utiliser pour tout code qui lit ou écrit des données métier (stockage, services, routes, listes, recherches, totaux, exports, fichiers, journaux) ou qui touche aux utilisateurs et aux rôles.
---
# Isolation et permissions

Une fuite entre deux organisations est le défaut le plus grave du projet.

## Règles
- `Contexte(organisation_id, utilisateur_id)` est le premier argument de toute méthode métier.
- Il vient de la session authentifiée, après vérification de l'adhésion, jamais d'un champ envoyé par le client.
- Pas de `get(id)` sans contexte.
- Tout identifiant reçu en référence (compte, personne, unité, catégorie) doit appartenir à la même organisation.
- Objet d'une autre organisation : la même erreur « introuvable » qu'un objet inexistant.
- Refus par défaut : chaque action exige une permission nommée, vérifiée dans le service, pas seulement dans l'API ou l'écran.
- Adhésion retirée ou compte désactivé : accès coupé immédiatement.
- Les unicités sont propres à chaque organisation.
- Nul ne s'attribue des droits qu'il n'a pas. Une organisation garde au moins un administrateur.

## Endroits souvent oubliés
Totaux et compteurs, recherche, autocomplétion, exports, messages d'erreur, journaux, caches, fichiers, tâches différées.

## Test obligatoire
L'organisation B appelle chaque méthode avec les identifiants de A : elle obtient « introuvable » ou une liste vide, et ses totaux n'incluent rien de A. Un test parcourt les contrats de stockage et échoue si une méthode n'est pas couverte.
