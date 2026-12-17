# AGENTS.md — Règles de travail

Projet : plateforme universelle et modulaire de gestion des organisations. Le nom commercial n'est pas choisi : le paquet s'appelle `noyau`, le nom affiché viendra d'un réglage `APP_NAME`.

C'est un projet de long terme : la justesse et la clarté passent avant la vitesse. Tu travailles avec moi en français, sur un téléphone Android, dans Termux.

## À chaque session

1. Lis `PROJECT_STATE.md`.
2. Lis dans `ROADMAP.md` les sections 1 à 5 et la vague en cours.
3. Présente ton plan et **attends mon accord** avant de coder.
4. Réalise, teste, revois, puis mets à jour `PROJECT_STATE.md`.
5. Arrête-toi. Ne commence la vague suivante que si j'écris « vague suivante ».

## Skills : lis celui du sujet avant d'agir

| Sujet | Skill |
| --- | --- |
| planifier, réaliser, clore une vague | `vague` |
| montants, comptes, soldes, dettes | `argent` |
| organisations, rôles, accès aux données | `isolation` |
| tests | `tests` |
| MariaDB, migrations, sauvegardes | `base-de-donnees` |
| API, authentification, dépendances | `api` |
| revue avant clôture | `revue` |
| écrans | `interface` |

## Règles absolues

- Une seule vague à la fois. N'ajoute rien qui n'y figure pas.
- `noyau/core/` et `noyau/domains/` n'importent ni FastAPI, ni Pydantic, ni SQLAlchemy.
- Toute opération sur des données métier reçoit un contexte (organisation, utilisateur).
- Aucun montant en `float` : uniquement `Decimal` avec sa devise.
- Aucune opération financière validée n'est modifiée ou supprimée.
- Aucun code propre à une organisation ou à un secteur dans le noyau.
- N'invente pas de règle métier : pose la question.
- Aucun secret ni donnée réelle dans le code, Git ou les échanges.
- Demande avant d'effacer des fichiers ou une base, de changer de bibliothèque ou de faire `git push`.
- Ne déclare « terminé » que ce qui a été exécuté et testé.
- Ne modifie pas `.agents/` sans me le demander.

## Contraintes Termux

- Pas de root, pas de Docker. Utilise `$TMPDIR`, pas `/tmp`.
- Si un paquet exige une compilation longue ou échoue, arrête et propose une solution.
- Mémoire limitée : tests ciblés pendant le travail, suite complète à la fin.
- Arrête les serveurs lancés pour les tests.
- Note dans `PROJECT_STATE.md` les commandes qui fonctionnent sur ce téléphone.
