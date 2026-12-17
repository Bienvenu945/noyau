# État du projet

**Vague en cours :** V0.0 — Terrain (terminée ; prête pour V0.1 — Organisation, accès, audit)

## Terminé
- **V0.0 — Terrain :**
  - Structure initiale (`noyau/`, `tests/`, `docs/`, `Makefile`, `pyproject.toml`, `CHANGELOG.md`, `.gitignore`).
  - Environnement virtuel `.venv` avec `pytest 9.2.0` (`Python 3.14.10`) et test smoke vert (`make check`).
  - Essais dans `$TMPDIR` de MariaDB, Vite, FastAPI/`pydantic-core` et Argon2 documentés.
  - Workflow CI `.github/workflows/ci.yml`, dépôt GitHub public `https://github.com/Bienvenu945/noyau` (`origin`) et CI verte (run `50022597087`).

## Décisions
- Le cœur d'abord, sans interface.
- Paquet `noyau` ; nom commercial à choisir avant V1.1.
- `PROJECT_STATE/PROJECT_STATE.md` et `ROADMAP/ROADMAP.md` restent dans leurs sous-dossiers.

## Commandes qui fonctionnent sur ce téléphone
- Tests : `make check` (lance `.venv/bin/pytest`, Python `3.14.10`).
- MariaDB (`13.1.2-MariaDB`, paquet Termux `mariadb`) dans `$TMPDIR` :
  - Init : `mariadb-install-db --datadir="$TEST_DIR/data" --auth-root-authentication-method=normal`
  - Lancement local : `mariadbd --datadir="$TEST_DIR/data" --socket="$TEST_DIR/mysql.sock" --pid-file="$TEST_DIR/mysql.pid" --skip-networking`
  - Client : `mariadb -u root --socket="$TEST_DIR/mysql.sock" -e "SELECT VERSION();"`
  - Arrêt : `mariadb-admin -u root --socket="$TEST_DIR/mysql.sock" shutdown` (`-u root` requis pour le privilège `SHUTDOWN`).
- Vite (`vite 6.4.6`, `node v24.22.3`, `npm 12.2.3`) dans `$TMPDIR` :
  - Installation : `npm install --no-audit --no-fund`
  - Build : `node ./node_modules/vite/bin/vite.js build` (contournement du shebang `/usr/bin/env` ; `npm run build` échoue sinon avec `bad interpreter`).

## Derniers résultats de tests
- Local (`make check`) : `1 passed in 0.05s` (`tests/test_smoke.py::test_import_paquet_noyau`).
- CI GitHub (`Run CI 50022597087`) : `success` (`tests` en `11s`).

## Problèmes connus
- `pydantic-core` (Android arm64, tag `cp314-cp314-android_24_arm64_v8a`) : aucune wheel précompilée sur PyPI ; `pip install --only-binary=:all: fastapi uvicorn` rétrograde vers `fastapi==0.125.0` + `pydantic==1.10.27` (pur Python) ; `rustc`/`cargo` absents. Solution proposée pour V0.6 : tester l'API avec Pydantic v2 en CI Linux (wheels disponibles), ou installer `rust` / compiler en Termux uniquement si nécessaire en local.
- `argon2-cffi` / `argon2-cffi-bindings` : aucune wheel précompilée sur PyPI pour Python 3.14 Android (`ResolutionImpossible` avec `--only-binary=:all:`). Solution proposée pour V0.6 : compiler `argon2-cffi-bindings` avec `clang` (déjà installé) + paquet Termux `argon2`, ou tester `argon2-cffi` en CI Linux.
- `npm` (`12.2.3`) bloque par défaut le script `postinstall` d'`esbuild` (`allowScripts`) et `./node_modules/.bin/vite` échoue sur `/usr/bin/env` : lancer `node ./node_modules/vite/bin/vite.js build` (et au besoin utiliser le paquet Termux `esbuild` en V1.1).

## Prochaine tâche
Attendre « vague suivante » pour planifier la V0.1 — Organisation, accès, audit (et tag `v0.0` + `git push` de clôture si demandé).
