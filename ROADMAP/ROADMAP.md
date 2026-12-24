# Feuille de route maître — Plateforme de gestion des organisations

*Nom à choisir · réalisation par agy dans Termux · 17 décembre 2026*

Une vague = une capacité + ses tests + sa documentation + l'état mis à jour. Elle peut prendre plusieurs sessions. Aucune date n'est promise : seulement un ordre et des critères de « fini ». Les règles de travail sont dans `AGENTS.md`.

## 0. Vision

Permettre à toute organisation (association, ONG, école, entreprise, coopérative, club, communauté, institution) de gérer ses personnes, ses finances, ses activités et ses projets dans un espace unique, configurable et fiable.

```text
SAISIR → VALIDER → ENREGISTRER → CONTRÔLER → RENDRE COMPTE
```

## 1. Règles d'or

1. Tout montant affiché s'explique par des opérations enregistrées.
2. Aucune organisation n'accède aux données d'une autre.
3. Toute action sensible laisse une trace.
4. Les différences entre organisations se règlent par configuration ou module, jamais par code spécifique.

## 2. Périmètre

**Noyau (jusqu'à V1.0, sans interface graphique)** : organisations, utilisateurs, rôles, audit, personnes, unités, comptes, journal, recettes, dépenses, dettes, créances, activités simples, rapports, API.

**Après V1.0** : interface, projets, budgets, libre-service.

**Plus tard (modules)** : comptabilité réglementaire, ressources humaines, stocks, achats, documents, notifications, modules sectoriels, hors ligne, paiements mobiles.

**Hors périmètre jusqu'à décision explicite** : connexion bancaire, paie, déclarations fiscales, applications natives, IA qui modifie des montants.

## 3. Architecture

**Principe : CŒUR ≠ API ≠ INTERFACE.**

```text
CLI (puis API, puis interface web)
            |
   services métier (noyau)
            |
   contrats de stockage ──> mémoire (V0.1-V0.4) puis MariaDB (V0.5)
```

```text
projet/
├── noyau/
│   ├── core/       contexte, permissions, audit, montants, erreurs
│   ├── domains/    organisations, personnes, finances, activites
│   ├── storage/    contrats, mémoire, mariadb
│   ├── api/        (V0.6)
│   └── cli/
├── web/            (V1.1)
├── tests/
├── docs/
├── AGENTS.md  ROADMAP.md  PROJECT_STATE.md  CHANGELOG.md  Makefile
```

| Étape | Technologies |
| --- | --- |
| Cœur (V0.1-V0.4) | Python, bibliothèque standard, pytest |
| Stockage (V0.5) | MariaDB, SQLAlchemy, Alembic, PyMySQL |
| API (V0.6) | FastAPI, Pydantic, Uvicorn sans extras, Argon2id |
| Interface (V1.1) | React, TypeScript, Vite, Tailwind CSS |

## 4. Modèle du cœur

**Accès.** Un utilisateur (compte) n'est pas une personne (fiche). Il peut appartenir à plusieurs organisations, avec un rôle dans chacune. Toute méthode de stockage métier reçoit le contexte en premier argument. L'objet d'une autre organisation répond « introuvable ».

**Rôles initiaux** : administrateur, trésorier, gestionnaire, lecteur. Ce sont des groupes de permissions fines (ex. `finances.valider`).

**Argent.** `Decimal` + devise. Un compte (caisse, banque, mobile money) a une seule devise. On n'additionne jamais deux devises.

```text
SOLDE d'un compte = OUVERTURE + ENTRÉES VALIDÉES − SORTIES VALIDÉES
```

| Opération | Effet sur le compte | Recette ou dépense ? |
| --- | --- | --- |
| Recette encaissée | + | recette |
| Recette attendue | aucun | non (créance) |
| Dépense payée | − | dépense |
| Dépense non payée | aucun | non (dette) |
| Emprunt reçu / remboursé | + / − | non |
| Prêt accordé / récupéré | − / + | non |
| Virement | − puis + | non |
| Change | − puis +, avec taux | non |

- Une dette ou créance porte sa nature : régler une cotisation due est une recette, rembourser un prêt n'en est pas une.
- Un mouvement est brouillon (sans effet) puis validé (immuable).
- Une correction est une contre-écriture liée, motivée, datée du jour de la correction. L'original reste compté : ne pas l'exclure en plus.
- Un solde de caisse négatif est signalé.

## 5. Tests

Chaque règle a un test avec un résultat calculé à la main. Cas obligatoires : journal vide ; montant nul, négatif ou `float` refusé ; règlement partiel puis total ; contre-écriture ; virement ; change ; solde à une date passée ; accès interdit ; autre organisation ; compte désactivé.

Les tests utilisent toujours **deux organisations fictives de secteurs différents**. `make check` lance tout.

## 6. Vagues

### V0.0 — Terrain

- [x] git, environnement virtuel, pytest, structure, `Makefile` avec `make check`
- [x] essayer sur le téléphone : MariaDB, un build Vite, FastAPI avec `pydantic-core` précompilé, Argon2 ; noter les commandes
- [x] dépôt GitHub et CI qui lance les tests

*Fin :* `make check` passe sur le téléphone et la CI est verte. Un outil de vague future qui échoue est noté avec une solution proposée, sans bloquer le cœur.

### Jalon A — Le cœur (en mémoire)

**V0.1 — Organisation, accès, audit**

- [x] organisations, utilisateurs, adhésions, rôles, permissions
- [x] contexte obligatoire, journal d'audit
- [x] test qui vérifie que chaque méthode de stockage exige le contexte

*Fin :* un utilisateur de l'organisation A n'obtient rien de l'organisation B.

**V0.2 — Personnes et structure**

- [x] registre, types et statuts configurables, unités, archivage
- [x] vocabulaire réglable (membre, élève, employé, bénéficiaire)

*Fin :* deux organisations différentes se configurent sans changer le code.

**V0.3 — Montants, comptes, journal**

- [x] `Money`, comptes, ouverture, brouillon et validation
- [x] contre-écriture, virement, change, solde à une date

*Fin :* chaque solde se justifie ligne par ligne.

**V0.4 — Recettes, dépenses, dettes, créances**

- [x] catégories, recettes, dépenses
- [x] obligations avec nature, règlements partiels et totaux
- [x] `npm run demo` (ex-`python -m noyau demo`) : scénario chiffré lisible

*Fin :* chaque ligne du tableau de la section 4 a son test, et je vérifie la démo à la main.

### Jalon B — Durable et accessible

**V0.5 — MariaDB**

- [ ] schéma et migrations ; `organisation_id` partout ; clés étrangères composées `(organisation_id, id)`
- [ ] montants en `DECIMAL` ; transactions, idempotence, écritures simultanées
- [ ] commandes CLI persistantes ; sauvegarde et restauration

*Fin :* les mêmes tests de contrat passent en mémoire et sur MariaDB ; une restauration réussit.

**V0.6 — API**

- [ ] `/api/v1`, connexion, Argon2id, sessions, limitation des tentatives
- [ ] organisation demandée vérifiée côté serveur ; clé d'idempotence sur les créations financières
- [ ] contrôle CI : toute route a son test d'isolation

*Fin :* tout le cœur est utilisable par l'API, sans règle métier dans les routes.

**V0.7 — Activités et rapports**

- [ ] activités simples (réunion, événement), lieu, responsable
- [ ] état des comptes, recettes, dépenses, dettes et créances par période et devise ; export CSV

*Fin :* les rapports égalent les soldes du journal.

**V0.8 — Durcissement**

- [ ] revue de sécurité, secrets, dépendances, journaux
- [ ] tests de concurrence et de volume, documentation et limites connues

*Fin :* aucun défaut connu sur les règles d'or.

> **V1.0 — Jalon :** noyau fiable, utilisable en CLI et par API, sans interface graphique.

### Jalon C — L'interface

L'interface est une vue : aucune règle métier propre. Conçue pour le téléphone d'abord.

- **V1.1 — Socle :** choisir le nom, connexion, choix d'organisation, navigation, composants, états vide, chargement et erreur
- **V1.2 — Personnes et paramètres**
- **V1.3 — Finances**
- **V1.4 — Activités, rapports, tableau de bord** (données réelles avec leur période)
- **V1.5 — Projets et budgets** (cœur, API, écrans)
- **V1.6 — Libre-service :** création d'un espace, import, export complet

*Fin de chaque vague :* tests verts, puis mes captures et mes retours au début de la suivante.

> **V2.0 — Ouverture :** hébergement, sauvegardes surveillées, documentation, conditions d'utilisation, premières organisations réelles, une par une.

Avant V2.0, faire vérifier le droit du pays visé (données personnelles, comptabilité). Les données religieuses ou de santé demandent une attention particulière.

**V2.x — Modules selon la demande.**

## 7. Critères de réussite de la V1.0

- [ ] soldes vérifiables à partir des opérations
- [ ] isolation testée partout
- [ ] corrections et actions sensibles tracées
- [ ] restauration réussie
- [ ] le cœur fonctionne sans API ni interface
- [ ] aucune règle propre à un secteur dans le noyau

## 8. Avant d'ajouter une fonctionnalité

1. Sert-elle plusieurs types d'organisations ? Sinon, c'est un module.
2. Un réglage suffit-il ?
3. La règle métier est-elle confirmée et testable ?
4. Préserve-t-elle les règles d'or ?
5. Est-elle nécessaire maintenant ?

## 9. Règle d'or finale

**Ne pas tout construire d'un coup.**

```text
PETIT → FIABLE → TESTÉ → EXTENSIBLE → PUISSANT
```
