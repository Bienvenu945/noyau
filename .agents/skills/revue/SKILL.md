---
name: revue
description: Revue critique de code et de sécurité. Utiliser avant de clore une vague, avant un tag, ou quand l'utilisateur demande une revue, un audit ou « vérifie ».
---
# Revue

Relire comme si quelqu'un d'autre avait écrit le code, pour le casser.

1. `git diff` depuis le début de la vague, puis `make check`.
2. Essayer : autre organisation, montant nul ou négatif, flottant, deux devises, double envoi, double annulation, trop-perçu, compte désactivé (selon ce qui existe déjà).
3. Chercher : `float(`, `skip`, `xfail`, `except` qui avale, secrets, SQL concaténé, règle métier hors de `domains/`.
4. Pour chaque règle de la vague : quel test échouerait si on la supprimait ? Aucun veut dire test manquant.

Rapport : constats **bloquant / important / mineur** avec fichier:ligne, conséquence et reproduction, puis ce qui n'a pas été vérifié. « Aucun constat » n'est recevable qu'avec la liste des essais. Les bloquants se corrigent avant de clore.
