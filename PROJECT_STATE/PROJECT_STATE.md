# État du projet

**Vague en cours :** V0.2 — Personnes et structure (terminée ; prête pour V0.3 — Montants, comptes, journal)

## Terminé
- **V0.0 — Terrain :**
  - Structure initiale (`noyau/`, `tests/`, `docs/`, `Makefile`, `pyproject.toml`, `CHANGELOG.md`, `.gitignore`), puis migration vers Node.js 22 / TypeScript + Express dans AI Studio.
- **V0.1 — Organisation, accès, audit :**
  - `src/noyau/core/` : erreurs métier, `Contexte` obligatoire, `Clock` et `IdGenerator` injectables, catalogue de permissions fines et 4 rôles initiaux (`administrateur`, `tresorier`, `gestionnaire`, `lecteur`), `AuditEntry`.
  - `src/noyau/domains/organisations/` : `Organisation`, `Utilisateur`, `Role`, `Adhesion`, `OrganisationService` (amorçage, multi-organisations, refus par défaut, non-escalade, dernier administrateur protégé, révocation immédiate, audit).
  - `src/noyau/storage/` : contrats métier (`OrganisationScopedStore`, `AuditScopedStore`) imposant `Contexte` en premier argument et `MemoryStore` cloisonné.
  - Décision : `docs/decisions/0001-v01-organisation-acces-audit.md`.
- **V0.2 — Personnes et structure :**
  - `src/noyau/domains/personnes/` : `VocabulaireOrganisation`, `TypePersonne`, `StatutPersonne`, `Unite` (hiérarchie sans cycle), `Personne` (multi-unités, attributs configurables), `PersonnesService` (archivage/réactivation, audit, permissions `personnes.lire`/`personnes.ecrire`/`organisation.modifier`).
  - `src/noyau/storage/` : contrat `PersonnesScopedStore` (`PERSONNES_SCOPED_METHODS`) et implémentation `MemoryStore` avec protection anti-écrasement inter-organisations.
  - Tests : `tests/v02_personnes_structure.test.ts` (deux organisations de secteurs différents configurées sans changer le code, isolation, contrat de stockage, archivage, cycles).
  - Décision : `docs/decisions/0002-v02-personnes-et-structure.md`.

## Décisions
- Le cœur d'abord, sans interface graphique métier jusqu'à V1.0.
- Paquet `noyau` (`APP_NAME` configurable) ; nom commercial à choisir avant V1.1.
- `PROJECT_STATE/PROJECT_STATE.md` et `ROADMAP/ROADMAP.md` restent dans leurs sous-dossiers.

## Commandes qui fonctionnent ici
- Installation (Termux / local) : `npm install --no-audit --no-fund`
- Tests : `npm test` (`node ./node_modules/typescript/bin/tsc && node --test dist/tests/*.test.js`).
- Vérification de types : `npm run lint` (`node ./node_modules/typescript/bin/tsc --noEmit`).
- Compilation : `npm run build` (`node ./node_modules/typescript/bin/tsc`).
- Serveur (port 3000) : `npm run dev` (`tsx server.ts` en studio, ou `npm run build && npm start`).

## Derniers résultats de tests
- `npm test` : `23 passed, 0 failed` (`tests/smoke.test.ts`, `tests/v01_organisation_acces_audit.test.ts`, `tests/v02_personnes_structure.test.ts`).

## Points d'attention / hors périmètre noté
- `desactiverUtilisateur` refuse la désactivation globale d'un compte actif dans une autre organisation (le message ne révèle pas quelle autre organisation). Le flux d'invitation utilisateur et l'administration plateforme (désactivation globale vs suspension locale) sont à cadrer avant V0.6.
- Aucun dépôt `.git` présent dans le conteneur : pas de `git diff` / tag local possible ici.

## Prochaine tâche
V0.3 — Montants, comptes, journal (`Money`, comptes, ouverture, brouillon et validation, contre-écriture, virement, change, solde à une date).
