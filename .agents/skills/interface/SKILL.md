---
name: interface
description: Conception des écrans React (V1.1 et après). Utiliser pour tout fichier dans web/, un écran, un composant, un formulaire, la navigation, un style ou le tableau de bord.
---
# Interface

- Une vue : aucune règle métier, aucun total calculé dans le navigateur.
- Avant de coder un écran : qui s'en sert, pour quelle tâche, quelle action principale.
- D'abord 360 px de large, puis tablette et ordinateur.
- Couleurs, espacements et tailles de texte définis une fois ; une couleur d'accent ; aucun décor inutile.
- États vide, chargement, erreur, succès et accès refusé sur chaque écran.
- Formulaires courts, étiquettes visibles, erreur près du champ, clavier numérique pour les montants, bouton bloqué pendant l'envoi.
- Sur réseau instable, dire clairement « enregistré » ou « non enregistré ».
- Contraste AA, cibles tactiles d'au moins 44 px, navigation au clavier.
- Textes dans un fichier de traduction, vocabulaire de l'organisation, nom via `APP_NAME`.
- Montants et dates formatés selon les réglages régionaux.
- Aucune donnée inventée dans un écran réel.
