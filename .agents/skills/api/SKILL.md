---
name: api
description: API FastAPI et sécurité web. Utiliser pour noyau/api, une route, un schéma Pydantic, la connexion, les mots de passe, les sessions, les erreurs HTTP, un export ou l'ajout d'une dépendance.
---
# API et sécurité

## Routes
- Minces : validation, contexte de session, service, réponse. Aucune règle métier.
- Schémas d'entrée et de sortie distincts ; champs inconnus refusés.
- Organisation, auteur, statut et solde ne viennent jamais du corps de la requête.
- Montants en **chaînes** JSON (`"1500.00"`) avec leur devise : un nombre JSON devient un flottant dans le navigateur.
- Listes paginées avec taille maximale.
- `Idempotency-Key` sur les créations financières.
- Erreurs uniformes, sans trace ni SQL.

## Authentification
- Argon2id. Même message pour compte inconnu et mot de passe faux ; tentatives limitées.
- Jeton de session aléatoire, seule son empreinte en base ; cookie `HttpOnly`, `Secure`, `SameSite=Lax` ; expiration ; révocation à la déconnexion, au changement de mot de passe et à la désactivation.
- Protection CSRF sur toute écriture.

## Aussi
- Export CSV : précéder d'une apostrophe les textes saisis qui commencent par `=`, `+`, `-` ou `@` (injection de formules), sans toucher aux montants.
- Aucun mot de passe, jeton ni donnée personnelle dans les journaux.
- Avant d'installer un paquet : vérifier son nom exact et qu'il est maintenu, puis fixer la version.
