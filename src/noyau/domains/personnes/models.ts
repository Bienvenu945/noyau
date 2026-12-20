/** Vocabulaire configurable par organisation (ex. membre, élève, employé, bénéficiaire). */
export interface VocabulaireOrganisation {
  readonly organisationId: string;
  readonly personneSingulier: string;
  readonly personnePluriel: string;
  readonly uniteSingulier: string;
  readonly unitePluriel: string;
  readonly modifieLe: string | null;
}

export const VOCABULAIRE_DEFAUT = Object.freeze({
  personneSingulier: "personne",
  personnePluriel: "personnes",
  uniteSingulier: "unité",
  unitePluriel: "unités",
});

/** Type de fiche configurable par organisation (ex. Adhérent, Bénévole, Élève, Salarié). */
export interface TypePersonne {
  readonly id: string;
  readonly organisationId: string;
  readonly nom: string;
  readonly actif: boolean;
  readonly creeLe: string;
}

/** Statut configurable par organisation (ex. Actif, À jour, Suspendu, Diplômé). */
export interface StatutPersonne {
  readonly id: string;
  readonly organisationId: string;
  readonly nom: string;
  readonly actif: boolean;
  readonly creeLe: string;
}

/** Unité structurelle d'une organisation (atelier, section, classe, équipe, etc.). */
export interface Unite {
  readonly id: string;
  readonly organisationId: string;
  readonly nom: string;
  readonly typeUnite: string;
  readonly parentId: string | null;
  readonly archivee: boolean;
  readonly creeeLe: string;
  readonly archiveeLe: string | null;
}

export type AttributValeur = string | number | boolean | null;

/** Fiche personne dans le registre d'une organisation (distincte d'un compte Utilisateur). */
export interface Personne {
  readonly id: string;
  readonly organisationId: string;
  readonly reference: string | null;
  readonly nom: string;
  readonly prenom: string;
  readonly email: string | null;
  readonly telephone: string | null;
  readonly typeId: string;
  readonly statutId: string;
  readonly uniteIds: readonly string[];
  readonly attributs: Readonly<Record<string, AttributValeur>>;
  readonly archivee: boolean;
  readonly creeeLe: string;
  readonly archiveeLe: string | null;
}
