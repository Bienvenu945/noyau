import { PermissionDeniedError } from "./errors.js";

/** Catalogue des permissions fines du noyau. */
export const PERMISSIONS = [
  "organisation.lire",
  "organisation.modifier",
  "acces.lire",
  "acces.gerer",
  "audit.lire",
  "personnes.lire",
  "personnes.ecrire",
  "finances.lire",
  "finances.ecrire",
  "finances.valider",
  "activites.lire",
  "activites.ecrire",
  "rapports.lire",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_SET: ReadonlySet<string> = new Set(PERMISSIONS);

export type RoleNomInitial = "administrateur" | "tresorier" | "gestionnaire" | "lecteur";

/** Rôles initiaux : groupes de permissions fines (refus par défaut). */
export const ROLES_INITIAUX: Readonly<Record<RoleNomInitial, readonly Permission[]>> =
  Object.freeze({
    administrateur: Object.freeze([...PERMISSIONS] as const),
    tresorier: Object.freeze([
      "organisation.lire",
      "personnes.lire",
      "finances.lire",
      "finances.ecrire",
      "finances.valider",
      "activites.lire",
      "rapports.lire",
    ] as const),
    gestionnaire: Object.freeze([
      "organisation.lire",
      "personnes.lire",
      "personnes.ecrire",
      "finances.lire",
      "activites.lire",
      "activites.ecrire",
      "rapports.lire",
    ] as const),
    lecteur: Object.freeze([
      "organisation.lire",
      "personnes.lire",
      "finances.lire",
      "activites.lire",
      "rapports.lire",
    ] as const),
  });

export function hasPermission(
  permissions: ReadonlySet<Permission>,
  requise: Permission,
): boolean {
  return permissions.has(requise);
}

export function exigerPermission(
  permissions: ReadonlySet<Permission>,
  requise: Permission,
): void {
  if (!hasPermission(permissions, requise)) {
    throw new PermissionDeniedError(`Permission requise manquante : ${requise}.`);
  }
}

export function estSousEnsemblePermissions(
  candidat: ReadonlySet<Permission>,
  detenu: ReadonlySet<Permission>,
): boolean {
  for (const perm of candidat) {
    if (!detenu.has(perm)) {
      return false;
    }
  }
  return true;
}
