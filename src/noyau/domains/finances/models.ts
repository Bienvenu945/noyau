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
  "operation",
  "obligation",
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

export const TYPES_OPERATION = ["recette", "depense"] as const;
export type TypeOperation = (typeof TYPES_OPERATION)[number];

export const SENS_OBLIGATION = ["creance", "dette"] as const;
export type SensObligation = (typeof SENS_OBLIGATION)[number];

export const NATURES_OBLIGATION = ["recette", "depense", "emprunt", "pret"] as const;
export type NatureObligation = (typeof NATURES_OBLIGATION)[number];

export interface CategorieOperation {
  readonly id: string;
  readonly organisationId: string;
  readonly nom: string;
  readonly type: TypeOperation;
  readonly actif: boolean;
  readonly creeLe: string;
  readonly desactiveLe: string | null;
}

export interface OperationFinanciere {
  readonly id: string;
  readonly organisationId: string;
  readonly type: TypeOperation;
  readonly categorieId: string;
  readonly compteId: string;
  readonly mouvementId: string;
  readonly montant: Money;
  readonly devise: string;
  readonly dateMetier: string;
  readonly libelle: string;
  readonly personneId: string | null;
  readonly obligationId: string | null;
  readonly reglementId: string | null;
  readonly creeLe: string;
}

export interface Obligation {
  readonly id: string;
  readonly organisationId: string;
  readonly sens: SensObligation;
  readonly nature: NatureObligation;
  readonly principal: Money;
  readonly devise: string;
  readonly dateMetier: string;
  readonly echeance: string | null;
  readonly libelle: string;
  readonly categorieId: string | null;
  readonly personneId: string | null;
  readonly mouvementInitialId: string | null;
  readonly creeLe: string;
}

export interface ReglementObligation {
  readonly id: string;
  readonly organisationId: string;
  readonly obligationId: string;
  readonly compteId: string;
  readonly mouvementId: string;
  readonly montant: Money;
  readonly devise: string;
  readonly dateMetier: string;
  readonly operationGenereeId: string | null;
  readonly creeLe: string;
}

export interface EtatObligation {
  readonly obligation: Obligation;
  readonly principal: Money;
  readonly totalRegle: Money;
  readonly resteDu: Money;
  readonly soldee: boolean;
  readonly reglements: readonly ReglementObligation[];
}

export interface TotauxOperationsDevise {
  readonly devise: string;
  readonly totalRecettes: Money;
  readonly totalDepenses: Money;
  readonly resultatNet: Money;
}
