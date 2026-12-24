import type { Money } from "../../core/money.js";

export const TYPES_COMPTE = ["caisse", "banque", "mobile_money", "autre"] as const;
export type TypeCompte = (typeof TYPES_COMPTE)[number];

export const SENS_MOUVEMENT = ["entree", "sortie"] as const;
export type SensMouvement = (typeof SENS_MOUVEMENT)[number];

export const STATUTS_MOUVEMENT = ["brouillon", "valide"] as const;
export type StatutMouvement = (typeof STATUTS_MOUVEMENT)[number];

export const SOURCES_MOUVEMENT = [
  "ouverture",
  "manuel",
  "contre_ecriture",
  "virement",
  "change",
] as const;
export type SourceMouvement = (typeof SOURCES_MOUVEMENT)[number];

export interface Compte {
  readonly id: string;
  readonly organisationId: string;
  readonly nom: string;
  readonly type: TypeCompte;
  readonly devise: string;
  readonly actif: boolean;
  readonly creeLe: string;
  readonly desactiveLe: string | null;
}

export interface Mouvement {
  readonly id: string;
  readonly organisationId: string;
  readonly compteId: string;
  readonly sens: SensMouvement;
  readonly montant: Money;
  readonly devise: string;
  readonly dateMetier: string;
  readonly creeLe: string;
  readonly valideLe: string | null;
  readonly statut: StatutMouvement;
  readonly source: SourceMouvement;
  readonly libelle: string;
  readonly motif: string | null;
  readonly annuleId: string | null;
  readonly lotId: string | null;
  readonly tauxChange: string | null;
}

export interface FiltreMouvements {
  readonly compteId?: string;
  readonly statut?: StatutMouvement;
  readonly jusquAu?: string;
}

export interface SoldeCompte {
  readonly compteId: string;
  readonly devise: string;
  readonly dateReference: string | null;
  readonly solde: Money;
  readonly totalEntrees: Money;
  readonly totalSorties: Money;
  readonly nombreMouvementsValides: number;
  readonly soldeNegatifSignale: boolean;
}

export interface ResultatValidation {
  readonly mouvement: Mouvement;
  readonly solde: SoldeCompte;
  readonly soldeNegatifSignale: boolean;
}

export interface ResultatVirement {
  readonly lotId: string;
  readonly sortie: Mouvement;
  readonly entree: Mouvement;
  readonly soldeNegatifSignale: boolean;
}

export interface ResultatChange {
  readonly lotId: string;
  readonly sortie: Mouvement;
  readonly entree: Mouvement;
  readonly tauxChange: string;
  readonly soldeNegatifSignale: boolean;
}
