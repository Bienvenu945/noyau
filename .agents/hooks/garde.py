#!/usr/bin/env python3
"""Garde-fou PreToolUse : lit l'appel d'outil sur stdin, répond par une décision JSON.

Antigravity bloque l'outil si la réponse manque : ce script doit toujours répondre.
"""
import json
import re
import sys

INTERDIT = [
    (r"\bgit\s+push\b.*\s(--force(?!-with-lease)|-f)(\s|$)", "Push forcé interdit."),
    (r"\brm\s+-\w*r\w*\s+(/|~/?|\$HOME/?)\*?(\s|$)", "Effacer la racine ou le dossier personnel est interdit."),
]
CONFIRMER = [
    (r"\bgit\s+push\b", "Envoi vers le dépôt distant."),
    (r"\bgit\s+(reset\s+--hard|clean\b|restore\b|checkout\s+(--\s|\.))", "Peut effacer du travail non enregistré."),
    (r"\brm\s+-\w*r", "Suppression récursive."),
    (r"\bdrop\s+(database|table)\b", "Destruction de données."),
    (r"\b(curl|wget)\b.*\|\s*(ba)?sh\b", "Exécution d'un script téléchargé."),
]
SECRET = re.compile(r"(^|/)\.env($|\.(?!example$))|\.(pem|key)$", re.IGNORECASE)


def decider(appel):
    args = appel["toolCall"]["args"]
    commande = args.get("CommandLine")
    if commande is not None:
        for decision, regles in (("deny", INTERDIT), ("force_ask", CONFIRMER)):
            for motif, raison in regles:
                if re.search(motif, commande, re.IGNORECASE):
                    return decision, raison
        return "ask", "Permission habituelle."
    cible = str(args.get("TargetFile") or args.get("path") or args.get("file_path") or "")
    if SECRET.search(cible):
        return "deny", "Fichier de secrets : seul l'utilisateur le modifie."
    return "allow", "Écriture autorisée."


try:
    decision, raison = decider(json.load(sys.stdin))
except Exception as erreur:
    decision, raison = "force_ask", f"Garde-fou en erreur : {erreur}"
print(json.dumps({"decision": decision, "reason": raison}, ensure_ascii=False))
