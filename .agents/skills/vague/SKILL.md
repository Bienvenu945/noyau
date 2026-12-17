---
name: vague
description: Méthode pour planifier, réaliser et clore une vague de ROADMAP.md. Utiliser quand l'utilisateur écrit « vague suivante », « commence la V0.x », « reprends », « état », ou demande un plan.
---
# Conduire une vague

## 1. Comprendre
- Lire `PROJECT_STATE.md`, la vague dans `ROADMAP.md` et les fichiers concernés.
- Lancer `make check` avant de changer quoi que ce soit (dès qu'il existe). S'il est déjà rouge, le dire et réparer d'abord.

## 2. Planifier, puis attendre l'accord
En moins d'une page :
- le but et le critère « Fin » ;
- des étapes de quelques fichiers, chacune vérifiable ;
- pour chaque règle métier, un exemple chiffré avec le résultat attendu ;
- les hypothèses et au plus trois questions, les plus bloquantes.

## 3. Réaliser
- Une étape à la fois : test qui échoue, code, test vert, commit.
- Une idée hors périmètre se note dans `PROJECT_STATE.md`, sans la réaliser.
- Après deux échecs sur la même erreur : s'arrêter, donner la cause probable et les options.

## 4. Garder les décisions
Pour un choix difficile à défaire (schéma, bibliothèque, règle financière, sécurité), écrire `docs/decisions/NNNN-titre.md` : contexte, options, choix, conséquences. Une nouvelle décision remplace l'ancienne sans la réécrire.

## 5. Clore
- [ ] critère « Fin » démontré
- [ ] `make check` vert, sortie montrée
- [ ] skill `revue` appliqué, aucun constat bloquant
- [ ] `PROJECT_STATE.md`, `CHANGELOG.md` et documentation à jour
- [ ] commit ; après validation par l'utilisateur, tag `v0.x` et proposition de `git push` (le téléphone n'est pas une sauvegarde)

Rapport : **Fait** · **Tests** (sortie réelle) · **À vérifier vous-même** (commandes exactes) · **Non fait ou non vérifié** · **Questions**
