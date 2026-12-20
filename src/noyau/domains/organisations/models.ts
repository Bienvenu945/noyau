import type { Permission } from "../../core/permissions.js";

/** Espace organisationnel cloisonné. */
export interface Organisation {
  readonly id: string;
  readonly nom: string;
  readonly secteur: string;
  readonly active: boolean;
  readonly creeeLe: string;
}

/** Compte utilisateur (distinct d'une fiche personne). */
export interface Utilisateur {
  readonly id: string;
  readonly identifiant: string;
  readonly nom: string;
  readonly actif: boolean;
  readonly creeLe: string;
}

/** Rôle propre à une organisation, regroupant des permissions fines. */
export interface Role {
  readonly id: string;
  readonly organisationId: string;
  readonly nom: string;
  readonly permissions: ReadonlySet<Permission>;
  readonly systeme: boolean;
  readonly creeLe: string;
}

/** Adhésion d'un utilisateur à une organisation avec un rôle donné. */
export interface Adhesion {
  readonly id: string;
  readonly organisationId: string;
  readonly utilisateurId: string;
  readonly roleId: string;
  readonly active: boolean;
  readonly creeeLe: string;
  readonly retireeLe: string | null;
}
