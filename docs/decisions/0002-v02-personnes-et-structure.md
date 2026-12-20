# 0002 — Modèle V0.2 : personnes, structure et vocabulaire réglable

## Contexte
La vague V0.2 introduit le registre des personnes, la hiérarchie d'unités, les types et statuts configurables, l'archivage et le vocabulaire propre à chaque organisation, sans aucun code spécifique à un secteur.

## Décisions
- **Séparation `Utilisateur` / `Personne`** : `Personne` est une fiche du registre organisationnel, indépendante des comptes d'accès (`Utilisateur`).
- **Rattachement multi-unités** : une `Personne` porte `uniteIds: readonly string[]` (0, 1 ou plusieurs unités non archivées de la même organisation).
- **Vocabulaire réglable par organisation** : `VocabulaireOrganisation` personnalise les libellés singulier/pluriel des personnes et des unités (`membre`, `élève`, `employé`, `bénéficiaire`, `atelier`, `section`, etc.) avec la permission `organisation.modifier`.
- **Types et statuts configurables** : `TypePersonne` et `StatutPersonne` sont propres à chaque organisation (unicité du nom par organisation), désactivables sans casser les fiches existantes.
- **Hiérarchie d'unités sans cycle** : `Unite.parentId` référence une unité active de la même organisation ; toute boucle d'ascendance est refusée (`ValidationError`).
- **Archivage réversible et lecture seule** : archiver une fiche `Personne` ou une `Unite` bloque toute modification jusqu'à réactivation explicite ; une unité ne peut être archivée tant qu'elle possède des unités enfants actives.
- **Cloisonnement et unicités** : toute référence (`typeId`, `statutId`, `uniteIds`, `parentId`, filtres de liste) est vérifiée dans `ctx.organisationId` et renvoie `NotFoundError` si elle appartient à une autre organisation.
