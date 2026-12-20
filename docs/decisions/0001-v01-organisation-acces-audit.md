# 0001 — Modèle V0.1 : organisations, accès et audit (en mémoire)

## Contexte
La vague V0.1 pose les fondations d'isolation et de traçabilité du noyau en TypeScript/Node.js (après migration depuis le squelette Python V0.0).

## Décisions
- **Contexte obligatoire** : `Contexte(organisationId, utilisateurId)` est le premier argument de toute méthode de stockage métier (`OrganisationScopedStore`, `AuditScopedStore`). Toute absence ou valeur invalide lève `ValidationError`.
- **Séparation compte / personne** : `Utilisateur` représente uniquement un compte d'accès pouvant appartenir à plusieurs organisations via `Adhesion`.
- **Isolation par erreur uniforme** : lire ou modifier un objet appartenant à une autre organisation retourne `null` côté stockage et `NotFoundError` côté service, exactement comme pour un identifiant inexistant.
- **Refus par défaut et non-escalade** : les 4 rôles initiaux (`administrateur`, `tresorier`, `gestionnaire`, `lecteur`) sont des ensembles de permissions fines. Un acteur ne peut ni créer un rôle ni attribuer un rôle contenant des permissions qu'il ne détient pas.
- **Dernier administrateur protégé** : une organisation conserve toujours au moins un utilisateur actif disposant d'un rôle portant `acces.gerer`.
- **Non-ingérence sur les rôles supérieurs** : un délégué disposant de `acces.gerer` ne peut ni rétrograder, ni retirer, ni désactiver un membre détenant des permissions qu'il ne possède pas lui-même.
- **Anti-écrasement inter-organisations** : `MemoryStore` vérifie l'organisation de l'entité existante avant toute mise à jour de rôle ou d'adhésion.
- **Révocation immédiate** : `resoudrePermissionsActives` revalide à chaque opération l'organisation active, le compte actif, l'adhésion active et le rôle courant.

## Limite connue / point d'attention pour V0.5–V0.6
- `desactiverUtilisateur(ctx, utilisateurId)` exige désormais une adhésion active dans `ctx.organisationId` et refuse la désactivation globale si le compte possède une autre organisation active (on retire son adhésion locale via `retirerMembre`). La distinction entre suspension locale et désactivation plateforme reste à préciser avant V0.6 (API/comptes).
- `ajouterMembre(ctx, utilisateurId, roleId)` suppose un identifiant utilisateur déjà connu ; un flux d'invitation / consentement devra être conçu avant V0.6.
