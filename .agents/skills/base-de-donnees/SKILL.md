---
name: base-de-donnees
description: MariaDB, SQLAlchemy et Alembic. Utiliser dès qu'on touche au schéma, à une migration, une requête, une transaction, noyau/storage/mariadb, la sauvegarde ou la restauration.
---
# Base de données

## Schéma
- InnoDB, `utf8mb4`, mode SQL strict.
- Montants en `DECIMAL(19,4)` (certaines devises ont 3 décimales), jamais `FLOAT` ni `DOUBLE`.
- `organisation_id NOT NULL`, `UNIQUE (organisation_id, id)`, clés étrangères composées, `ON DELETE RESTRICT`.
- La base contrôle aussi : `CHECK (montant > 0)`, unicités, références.
- Instants en UTC (`DATETIME(6)`), date métier en `DATE`.

## Écritures
- Une opération métier = une transaction.
- Avant un règlement, verrouiller l'obligation (`SELECT ... FOR UPDATE`) puis vérifier le reste.
- Idempotence : `UNIQUE (organisation_id, cle)` ; la même clé avec un autre contenu est une erreur.

## Migrations
- MariaDB valide implicitement chaque changement de structure : une migration qui échoue peut rester à moitié faite. Un changement par migration, sauvegarde avant.
- Relire ce qu'Alembic génère ; tester montée et descente sur une copie.
- Ne jamais modifier une migration déjà appliquée.

## Accès
Utilisateur applicatif au moindre privilège, jamais `root` ; identifiants dans `.env` ; requêtes paramétrées.

## Sauvegarde
`mariadb-dump --single-transaction`, puis restauration dans une base séparée et comparaison des soldes. Sans cette comparaison, la sauvegarde n'est pas validée.
