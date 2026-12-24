import type { AuditEntry } from "../core/audit.js";
import type { Contexte } from "../core/context.js";
import type {
  Adhesion,
  Organisation,
  Role,
  Utilisateur,
} from "../domains/organisations/models.js";
import type {
  Personne,
  StatutPersonne,
  TypePersonne,
  Unite,
  VocabulaireOrganisation,
} from "../domains/personnes/models.js";
import type {
  CategorieOperation,
  Compte,
  FiltreMouvements,
  Mouvement,
  Obligation,
  OperationFinanciere,
  ReglementObligation,
  TypeOperation,
} from "../domains/finances/models.js";

/**
 * Contrat de stockage métier cloisonné pour les organisations, rôles et adhésions.
 * Règle absolue : chaque méthode reçoit `ctx: Contexte` en premier argument.
 */
export interface OrganisationScopedStore {
  lireOrganisation(ctx: Contexte): Organisation | null;
  enregistrerOrganisation(ctx: Contexte, organisation: Organisation): void;

  lireRole(ctx: Contexte, roleId: string): Role | null;
  trouverRoleParNom(ctx: Contexte, nom: string): Role | null;
  listerRoles(ctx: Contexte): readonly Role[];
  enregistrerRole(ctx: Contexte, role: Role): void;

  lireAdhesion(ctx: Contexte, adhesionId: string): Adhesion | null;
  trouverAdhesionActiveParUtilisateur(
    ctx: Contexte,
    utilisateurId: string,
  ): Adhesion | null;
  listerAdhesions(ctx: Contexte): readonly Adhesion[];
  enregistrerAdhesion(ctx: Contexte, adhesion: Adhesion): void;

  lireUtilisateurDansOrganisation(
    ctx: Contexte,
    utilisateurId: string,
  ): Utilisateur | null;
  enregistrerUtilisateurDansOrganisation(
    ctx: Contexte,
    utilisateur: Utilisateur,
  ): void;
}

/**
 * Contrat de stockage métier cloisonné pour les personnes, unités, types, statuts et vocabulaire.
 * Règle absolue : chaque méthode reçoit `ctx: Contexte` en premier argument.
 */
export interface PersonnesScopedStore {
  lireVocabulaire(ctx: Contexte): VocabulaireOrganisation | null;
  enregistrerVocabulaire(ctx: Contexte, vocabulaire: VocabulaireOrganisation): void;

  lireTypePersonne(ctx: Contexte, typeId: string): TypePersonne | null;
  trouverTypePersonneParNom(ctx: Contexte, nom: string): TypePersonne | null;
  listerTypesPersonne(ctx: Contexte): readonly TypePersonne[];
  enregistrerTypePersonne(ctx: Contexte, typePersonne: TypePersonne): void;

  lireStatutPersonne(ctx: Contexte, statutId: string): StatutPersonne | null;
  trouverStatutPersonneParNom(ctx: Contexte, nom: string): StatutPersonne | null;
  listerStatutsPersonne(ctx: Contexte): readonly StatutPersonne[];
  enregistrerStatutPersonne(ctx: Contexte, statutPersonne: StatutPersonne): void;

  lireUnite(ctx: Contexte, uniteId: string): Unite | null;
  trouverUniteParNom(ctx: Contexte, nom: string): Unite | null;
  listerUnites(ctx: Contexte): readonly Unite[];
  enregistrerUnite(ctx: Contexte, unite: Unite): void;

  lirePersonne(ctx: Contexte, personneId: string): Personne | null;
  trouverPersonneParReference(ctx: Contexte, reference: string): Personne | null;
  listerPersonnes(ctx: Contexte): readonly Personne[];
  enregistrerPersonne(ctx: Contexte, personne: Personne): void;
}

/**
 * Contrat de stockage métier cloisonné pour les comptes et mouvements du journal.
 * Règle absolue : chaque méthode reçoit `ctx: Contexte` en premier argument.
 */
export interface FinancesScopedStore {
  lireCompte(ctx: Contexte, compteId: string): Compte | null;
  trouverCompteParNom(ctx: Contexte, nom: string): Compte | null;
  listerComptes(ctx: Contexte): readonly Compte[];
  enregistrerCompte(ctx: Contexte, compte: Compte): void;

  lireMouvement(ctx: Contexte, mouvementId: string): Mouvement | null;
  listerMouvements(ctx: Contexte, filtre?: FiltreMouvements): readonly Mouvement[];
  trouverContreEcriture(ctx: Contexte, mouvementOriginalId: string): Mouvement | null;
  enregistrerMouvement(ctx: Contexte, mouvement: Mouvement): void;
  enregistrerMouvementsAtomique(ctx: Contexte, mouvements: readonly Mouvement[]): void;

  lireCategorie(ctx: Contexte, categorieId: string): CategorieOperation | null;
  trouverCategorieParNom(
    ctx: Contexte,
    type: TypeOperation,
    nom: string,
  ): CategorieOperation | null;
  listerCategories(ctx: Contexte, type?: TypeOperation): readonly CategorieOperation[];
  enregistrerCategorie(ctx: Contexte, categorie: CategorieOperation): void;

  lireOperation(ctx: Contexte, operationId: string): OperationFinanciere | null;
  listerOperations(ctx: Contexte, type?: TypeOperation): readonly OperationFinanciere[];
  enregistrerOperation(ctx: Contexte, operation: OperationFinanciere): void;

  lireObligation(ctx: Contexte, obligationId: string): Obligation | null;
  listerObligations(ctx: Contexte): readonly Obligation[];
  enregistrerObligation(ctx: Contexte, obligation: Obligation): void;

  listerReglementsObligation(
    ctx: Contexte,
    obligationId: string,
  ): readonly ReglementObligation[];
  enregistrerReglementObligation(
    ctx: Contexte,
    reglement: ReglementObligation,
  ): void;
}

/**
 * Contrat de stockage métier cloisonné pour le journal d'audit.
 * Règle absolue : chaque méthode reçoit `ctx: Contexte` en premier argument.
 */
export interface AuditScopedStore {
  ajouterEntree(ctx: Contexte, entree: AuditEntry): void;
  listerEntrees(ctx: Contexte): readonly AuditEntry[];
}

/**
 * Opérations d'infrastructure / amorçage hors contexte métier (création d'espace,
 * résolution de session/adhésion et gestion globale des comptes utilisateurs).
 */
export interface AccesInfrastructureStore {
  enregistrerOrganisationBootstrap(
    organisation: Organisation,
    roles: readonly Role[],
    administrateur: Utilisateur,
    adhesion: Adhesion,
    entreeAudit: AuditEntry,
  ): void;
  trouverOrganisationPourAcces(organisationId: string): Organisation | null;
  trouverUtilisateur(utilisateurId: string): Utilisateur | null;
  trouverUtilisateurParIdentifiant(identifiant: string): Utilisateur | null;
  enregistrerUtilisateur(utilisateur: Utilisateur): void;
  trouverAdhesionActivePourAcces(
    organisationId: string,
    utilisateurId: string,
  ): Adhesion | null;
  listerOrganisationsUtilisateur(utilisateurId: string): readonly Organisation[];
}

export interface OrganisationStore
  extends OrganisationScopedStore,
    AccesInfrastructureStore {}

/** Liste exhaustive des méthodes métier devant exiger un Contexte en 1er argument. */
export const ORGANISATION_SCOPED_METHODS = [
  "lireOrganisation",
  "enregistrerOrganisation",
  "lireRole",
  "trouverRoleParNom",
  "listerRoles",
  "enregistrerRole",
  "lireAdhesion",
  "trouverAdhesionActiveParUtilisateur",
  "listerAdhesions",
  "enregistrerAdhesion",
  "lireUtilisateurDansOrganisation",
  "enregistrerUtilisateurDansOrganisation",
] as const satisfies readonly (keyof OrganisationScopedStore)[];

export const PERSONNES_SCOPED_METHODS = [
  "lireVocabulaire",
  "enregistrerVocabulaire",
  "lireTypePersonne",
  "trouverTypePersonneParNom",
  "listerTypesPersonne",
  "enregistrerTypePersonne",
  "lireStatutPersonne",
  "trouverStatutPersonneParNom",
  "listerStatutsPersonne",
  "enregistrerStatutPersonne",
  "lireUnite",
  "trouverUniteParNom",
  "listerUnites",
  "enregistrerUnite",
  "lirePersonne",
  "trouverPersonneParReference",
  "listerPersonnes",
  "enregistrerPersonne",
] as const satisfies readonly (keyof PersonnesScopedStore)[];

export const AUDIT_SCOPED_METHODS = [
  "ajouterEntree",
  "listerEntrees",
] as const satisfies readonly (keyof AuditScopedStore)[];

export const FINANCES_SCOPED_METHODS = [
  "lireCompte",
  "trouverCompteParNom",
  "listerComptes",
  "enregistrerCompte",
  "lireMouvement",
  "listerMouvements",
  "trouverContreEcriture",
  "enregistrerMouvement",
  "enregistrerMouvementsAtomique",
  "lireCategorie",
  "trouverCategorieParNom",
  "listerCategories",
  "enregistrerCategorie",
  "lireOperation",
  "listerOperations",
  "enregistrerOperation",
  "lireObligation",
  "listerObligations",
  "enregistrerObligation",
  "listerReglementsObligation",
  "enregistrerReglementObligation",
] as const satisfies readonly (keyof FinancesScopedStore)[];
