# Journal des changements

## V0.4 — Recettes, dépenses, dettes, créances (2026-12-24)
- Modèles et stockage `finances` étendus (`CategorieOperation`, `OperationFinanciere`, `Obligation`, `ReglementObligation`, `EtatObligation`, `TotauxOperationsDevise`) et contrat `FinancesScopedStore` vérifié.
- `FinancesService` : catégories configurables, recettes encaissées, dépenses payées, obligations (`recette`, `depense`, `emprunt`, `pret`), règlements partiels et totaux avec refus du trop-perçu, neutralisation après contre-écriture et totaux par devise.
- Démo CLI chiffrée `npm run demo` (`src/noyau/cli/demo.ts`).
- Suite de tests `tests/v04_recettes_dettes.test.ts` couvrant toutes les lignes du tableau de la section 4.
- Décision documentée dans `docs/decisions/0004-v04-recettes-dettes-creances.md`.

## V0.3 — Montants, comptes, journal (2026-12-24)
- Primitive `Money` (`src/noyau/core/money.ts`) immuable en `bigint` (unités mineures) avec gestion des décimales ISO 4217, refus des `float`/`NaN`/`Infinity`/`boolean` et répartition exacte sans perte de centime.
- Domaine `finances` (`Compte`, `Mouvement`, `SoldeCompte`, `FinancesService`) : comptes par devise, ouverture unique, brouillons modifiables puis validation immuable, contre-écriture liée datée du jour, virement et change atomiques, calcul de solde à une date et signalement de caisse négative.
- Contrat `FinancesScopedStore` (`FINANCES_SCOPED_METHODS`) exigeant `Contexte` en premier argument et implémentation cloisonnée dans `MemoryStore`.
- Suites de tests `tests/v03_money.test.ts` et `tests/v03_finances_journal.test.ts`.
- Décision documentée dans `docs/decisions/0003-v03-montants-comptes-journal.md`.

## V0.2 — Personnes et structure (2026-12-20)
- Domaine `personnes` (`VocabulaireOrganisation`, `TypePersonne`, `StatutPersonne`, `Unite`, `Personne`, `PersonnesService`) : registre indépendant des comptes `Utilisateur`, rattachement multi-unités, hiérarchie d'unités sans cycle, archivage/réactivation et attributs configurables.
- Contrat `PersonnesScopedStore` (toutes les méthodes reçoivent `Contexte` en premier argument) et implémentation cloisonnée dans `MemoryStore`.
- Suite de tests `tests/v02_personnes_structure.test.ts` démontrant la configuration indépendante de deux organisations de secteurs différents sans changer le code.
- Décision documentée dans `docs/decisions/0002-v02-personnes-et-structure.md`.

## V0.1 — Organisation, accès, audit (2026-12-19)
- Primitives `core/` : erreurs métier (`NotFoundError`, `PermissionDeniedError`, `ValidationError`, `ConflictError`), `Contexte` obligatoire, horloge et générateur d'IDs injectables, catalogue de permissions fines et 4 rôles initiaux, entrées d'audit immuables.
- Domaine `organisations` (`Organisation`, `Utilisateur`, `Role`, `Adhesion`, `OrganisationService`) avec refus par défaut, non-escalade de privilèges, protection du dernier administrateur et révocation immédiate.
- Contrats de stockage métier (`OrganisationScopedStore`, `AuditScopedStore`) imposant `Contexte` en premier argument et implémentation `MemoryStore` cloisonnée.
- Suite de tests `tests/v01_organisation_acces_audit.test.ts` utilisant deux organisations de secteurs différents (*Association Soleil* et *Coopérative Horizon*).
- Décision documentée dans `docs/decisions/0001-v01-organisation-acces-audit.md`.

## V0.0 — Terrain (2026-12-17)
- Structure initiale du dépôt (`noyau/`, `tests/`, `docs/`), `pyproject.toml`, `Makefile` (`make check`) et test smoke `pytest`.
- Banc d'essai sur Termux (MariaDB `13.1.2-MariaDB`, Vite `6.4.6`, FastAPI/`pydantic-core` et Argon2 sous Python `3.14.10`) documenté dans `PROJECT_STATE/PROJECT_STATE.md`.
- Dépôt GitHub `Bienvenu945/noyau` et workflow CI GitHub Actions (`.github/workflows/ci.yml`).
- Migration du socle vers Node.js 22 / TypeScript + Express dans AI Studio.
