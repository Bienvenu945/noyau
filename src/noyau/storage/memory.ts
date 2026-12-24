import type { AuditEntry } from "../core/audit.js";
import { assertContexte, type Contexte } from "../core/context.js";
import { ValidationError } from "../core/errors.js";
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
import type {
  AuditScopedStore,
  FinancesScopedStore,
  OrganisationStore,
  PersonnesScopedStore,
} from "./contracts.js";

function cloneOrganisation(org: Organisation): Organisation {
  return Object.freeze({ ...org });
}

function cloneUtilisateur(user: Utilisateur): Utilisateur {
  return Object.freeze({ ...user });
}

function cloneRole(role: Role): Role {
  return Object.freeze({
    ...role,
    permissions: new Set(role.permissions),
  });
}

function cloneAdhesion(adhesion: Adhesion): Adhesion {
  return Object.freeze({ ...adhesion });
}

function cloneAudit(entry: AuditEntry): AuditEntry {
  return Object.freeze({
    ...entry,
    details: Object.freeze({ ...entry.details }),
  });
}

function cloneVocabulaire(vocab: VocabulaireOrganisation): VocabulaireOrganisation {
  return Object.freeze({ ...vocab });
}

function cloneTypePersonne(tp: TypePersonne): TypePersonne {
  return Object.freeze({ ...tp });
}

function cloneStatutPersonne(sp: StatutPersonne): StatutPersonne {
  return Object.freeze({ ...sp });
}

function cloneUnite(unite: Unite): Unite {
  return Object.freeze({ ...unite });
}

function clonePersonne(personne: Personne): Personne {
  return Object.freeze({
    ...personne,
    uniteIds: Object.freeze([...personne.uniteIds]),
    attributs: Object.freeze({ ...personne.attributs }),
  });
}

function cloneCompte(compte: Compte): Compte {
  return Object.freeze({ ...compte });
}

function cloneMouvement(mouvement: Mouvement): Mouvement {
  return Object.freeze({ ...mouvement });
}

function cloneCategorie(categorie: CategorieOperation): CategorieOperation {
  return Object.freeze({ ...categorie });
}

function cloneOperation(operation: OperationFinanciere): OperationFinanciere {
  return Object.freeze({ ...operation });
}

function cloneObligation(obligation: Obligation): Obligation {
  return Object.freeze({ ...obligation });
}

function cloneReglement(reglement: ReglementObligation): ReglementObligation {
  return Object.freeze({ ...reglement });
}

/** Implémentation en mémoire (V0.1–V0.4) respectant le cloisonnement strict par organisation. */
export class MemoryStore
  implements OrganisationStore, PersonnesScopedStore, FinancesScopedStore, AuditScopedStore
{
  private readonly organisations = new Map<string, Organisation>();
  private readonly utilisateurs = new Map<string, Utilisateur>();
  private readonly roles = new Map<string, Role>();
  private readonly adhesions = new Map<string, Adhesion>();
  private readonly vocabulaires = new Map<string, VocabulaireOrganisation>();
  private readonly typesPersonne = new Map<string, TypePersonne>();
  private readonly statutsPersonne = new Map<string, StatutPersonne>();
  private readonly unites = new Map<string, Unite>();
  private readonly personnes = new Map<string, Personne>();
  private readonly comptes = new Map<string, Compte>();
  private readonly mouvements = new Map<string, Mouvement>();
  private readonly categories = new Map<string, CategorieOperation>();
  private readonly operations = new Map<string, OperationFinanciere>();
  private readonly obligations = new Map<string, Obligation>();
  private readonly reglements = new Map<string, ReglementObligation>();
  private readonly auditEntries: AuditEntry[] = [];

  enregistrerOrganisationBootstrap(
    organisation: Organisation,
    roles: readonly Role[],
    administrateur: Utilisateur,
    adhesion: Adhesion,
    entreeAudit: AuditEntry,
  ): void {
    this.organisations.set(organisation.id, cloneOrganisation(organisation));
    for (const role of roles) {
      if (role.organisationId !== organisation.id) {
        throw new ValidationError("Un rôle d'amorçage ne correspond pas à l'organisation.");
      }
      this.roles.set(role.id, cloneRole(role));
    }
    this.utilisateurs.set(administrateur.id, cloneUtilisateur(administrateur));
    if (adhesion.organisationId !== organisation.id) {
      throw new ValidationError("L'adhésion d'amorçage ne correspond pas à l'organisation.");
    }
    this.adhesions.set(adhesion.id, cloneAdhesion(adhesion));
    if (entreeAudit.organisationId !== organisation.id) {
      throw new ValidationError("L'entrée d'audit d'amorçage ne correspond pas à l'organisation.");
    }
    this.auditEntries.push(cloneAudit(entreeAudit));
  }

  trouverOrganisationPourAcces(organisationId: string): Organisation | null {
    const org = this.organisations.get(organisationId);
    return org ? cloneOrganisation(org) : null;
  }

  trouverUtilisateur(utilisateurId: string): Utilisateur | null {
    const user = this.utilisateurs.get(utilisateurId);
    return user ? cloneUtilisateur(user) : null;
  }

  trouverUtilisateurParIdentifiant(identifiant: string): Utilisateur | null {
    const normalise = identifiant.trim().toLowerCase();
    for (const user of this.utilisateurs.values()) {
      if (user.identifiant.toLowerCase() === normalise) {
        return cloneUtilisateur(user);
      }
    }
    return null;
  }

  enregistrerUtilisateur(utilisateur: Utilisateur): void {
    this.utilisateurs.set(utilisateur.id, cloneUtilisateur(utilisateur));
  }

  trouverAdhesionActivePourAcces(
    organisationId: string,
    utilisateurId: string,
  ): Adhesion | null {
    for (const adhesion of this.adhesions.values()) {
      if (
        adhesion.organisationId === organisationId &&
        adhesion.utilisateurId === utilisateurId &&
        adhesion.active
      ) {
        return cloneAdhesion(adhesion);
      }
    }
    return null;
  }

  listerOrganisationsUtilisateur(utilisateurId: string): readonly Organisation[] {
    const user = this.utilisateurs.get(utilisateurId);
    if (!user || !user.actif) {
      return [];
    }
    const ids = new Set<string>();
    for (const adhesion of this.adhesions.values()) {
      if (adhesion.utilisateurId === utilisateurId && adhesion.active) {
        ids.add(adhesion.organisationId);
      }
    }
    const result: Organisation[] = [];
    for (const id of ids) {
      const org = this.organisations.get(id);
      if (org && org.active) {
        result.push(cloneOrganisation(org));
      }
    }
    return Object.freeze(result);
  }

  // --- OrganisationScopedStore (Contexte obligatoire en 1er argument) ---

  lireOrganisation(ctx: Contexte): Organisation | null {
    assertContexte(ctx);
    const org = this.organisations.get(ctx.organisationId);
    return org ? cloneOrganisation(org) : null;
  }

  enregistrerOrganisation(ctx: Contexte, organisation: Organisation): void {
    assertContexte(ctx);
    if (organisation.id !== ctx.organisationId) {
      throw new ValidationError("Impossible de modifier une autre organisation.");
    }
    this.organisations.set(organisation.id, cloneOrganisation(organisation));
  }

  lireRole(ctx: Contexte, roleId: string): Role | null {
    assertContexte(ctx);
    const role = this.roles.get(roleId);
    if (!role || role.organisationId !== ctx.organisationId) {
      return null;
    }
    return cloneRole(role);
  }

  trouverRoleParNom(ctx: Contexte, nom: string): Role | null {
    assertContexte(ctx);
    const normalise = nom.trim().toLowerCase();
    for (const role of this.roles.values()) {
      if (
        role.organisationId === ctx.organisationId &&
        role.nom.toLowerCase() === normalise
      ) {
        return cloneRole(role);
      }
    }
    return null;
  }

  listerRoles(ctx: Contexte): readonly Role[] {
    assertContexte(ctx);
    const result: Role[] = [];
    for (const role of this.roles.values()) {
      if (role.organisationId === ctx.organisationId) {
        result.push(cloneRole(role));
      }
    }
    return Object.freeze(result);
  }

  enregistrerRole(ctx: Contexte, role: Role): void {
    assertContexte(ctx);
    if (role.organisationId !== ctx.organisationId) {
      throw new ValidationError("Impossible d'enregistrer un rôle pour une autre organisation.");
    }
    const existant = this.roles.get(role.id);
    if (existant && existant.organisationId !== ctx.organisationId) {
      throw new ValidationError("Impossible d'écraser un rôle d'une autre organisation.");
    }
    this.roles.set(role.id, cloneRole(role));
  }

  lireAdhesion(ctx: Contexte, adhesionId: string): Adhesion | null {
    assertContexte(ctx);
    const adhesion = this.adhesions.get(adhesionId);
    if (!adhesion || adhesion.organisationId !== ctx.organisationId) {
      return null;
    }
    return cloneAdhesion(adhesion);
  }

  trouverAdhesionActiveParUtilisateur(
    ctx: Contexte,
    utilisateurId: string,
  ): Adhesion | null {
    assertContexte(ctx);
    return this.trouverAdhesionActivePourAcces(ctx.organisationId, utilisateurId);
  }

  listerAdhesions(ctx: Contexte): readonly Adhesion[] {
    assertContexte(ctx);
    const result: Adhesion[] = [];
    for (const adhesion of this.adhesions.values()) {
      if (adhesion.organisationId === ctx.organisationId) {
        result.push(cloneAdhesion(adhesion));
      }
    }
    return Object.freeze(result);
  }

  enregistrerAdhesion(ctx: Contexte, adhesion: Adhesion): void {
    assertContexte(ctx);
    if (adhesion.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer une adhésion pour une autre organisation.",
      );
    }
    const existante = this.adhesions.get(adhesion.id);
    if (existante && existante.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser une adhésion d'une autre organisation.",
      );
    }
    this.adhesions.set(adhesion.id, cloneAdhesion(adhesion));
  }

  lireUtilisateurDansOrganisation(
    ctx: Contexte,
    utilisateurId: string,
  ): Utilisateur | null {
    assertContexte(ctx);
    const appartient = this.aDejaEteMembre(ctx.organisationId, utilisateurId);
    if (!appartient) {
      return null;
    }
    const user = this.utilisateurs.get(utilisateurId);
    return user ? cloneUtilisateur(user) : null;
  }

  enregistrerUtilisateurDansOrganisation(
    ctx: Contexte,
    utilisateur: Utilisateur,
  ): void {
    assertContexte(ctx);
    const appartient = this.aDejaEteMembre(ctx.organisationId, utilisateur.id);
    if (!appartient) {
      throw new ValidationError(
        "Impossible de modifier un utilisateur hors de cette organisation.",
      );
    }
    this.utilisateurs.set(utilisateur.id, cloneUtilisateur(utilisateur));
  }

  // --- PersonnesScopedStore (Contexte obligatoire en 1er argument) ---

  lireVocabulaire(ctx: Contexte): VocabulaireOrganisation | null {
    assertContexte(ctx);
    const vocab = this.vocabulaires.get(ctx.organisationId);
    return vocab ? cloneVocabulaire(vocab) : null;
  }

  enregistrerVocabulaire(ctx: Contexte, vocabulaire: VocabulaireOrganisation): void {
    assertContexte(ctx);
    if (vocabulaire.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer le vocabulaire d'une autre organisation.",
      );
    }
    this.vocabulaires.set(ctx.organisationId, cloneVocabulaire(vocabulaire));
  }

  lireTypePersonne(ctx: Contexte, typeId: string): TypePersonne | null {
    assertContexte(ctx);
    const tp = this.typesPersonne.get(typeId);
    if (!tp || tp.organisationId !== ctx.organisationId) {
      return null;
    }
    return cloneTypePersonne(tp);
  }

  trouverTypePersonneParNom(ctx: Contexte, nom: string): TypePersonne | null {
    assertContexte(ctx);
    const normalise = nom.trim().toLowerCase();
    for (const tp of this.typesPersonne.values()) {
      if (tp.organisationId === ctx.organisationId && tp.nom.toLowerCase() === normalise) {
        return cloneTypePersonne(tp);
      }
    }
    return null;
  }

  listerTypesPersonne(ctx: Contexte): readonly TypePersonne[] {
    assertContexte(ctx);
    const result: TypePersonne[] = [];
    for (const tp of this.typesPersonne.values()) {
      if (tp.organisationId === ctx.organisationId) {
        result.push(cloneTypePersonne(tp));
      }
    }
    return Object.freeze(result);
  }

  enregistrerTypePersonne(ctx: Contexte, typePersonne: TypePersonne): void {
    assertContexte(ctx);
    if (typePersonne.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer un type de personne pour une autre organisation.",
      );
    }
    const existant = this.typesPersonne.get(typePersonne.id);
    if (existant && existant.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser un type de personne d'une autre organisation.",
      );
    }
    this.typesPersonne.set(typePersonne.id, cloneTypePersonne(typePersonne));
  }

  lireStatutPersonne(ctx: Contexte, statutId: string): StatutPersonne | null {
    assertContexte(ctx);
    const sp = this.statutsPersonne.get(statutId);
    if (!sp || sp.organisationId !== ctx.organisationId) {
      return null;
    }
    return cloneStatutPersonne(sp);
  }

  trouverStatutPersonneParNom(ctx: Contexte, nom: string): StatutPersonne | null {
    assertContexte(ctx);
    const normalise = nom.trim().toLowerCase();
    for (const sp of this.statutsPersonne.values()) {
      if (sp.organisationId === ctx.organisationId && sp.nom.toLowerCase() === normalise) {
        return cloneStatutPersonne(sp);
      }
    }
    return null;
  }

  listerStatutsPersonne(ctx: Contexte): readonly StatutPersonne[] {
    assertContexte(ctx);
    const result: StatutPersonne[] = [];
    for (const sp of this.statutsPersonne.values()) {
      if (sp.organisationId === ctx.organisationId) {
        result.push(cloneStatutPersonne(sp));
      }
    }
    return Object.freeze(result);
  }

  enregistrerStatutPersonne(ctx: Contexte, statutPersonne: StatutPersonne): void {
    assertContexte(ctx);
    if (statutPersonne.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer un statut de personne pour une autre organisation.",
      );
    }
    const existant = this.statutsPersonne.get(statutPersonne.id);
    if (existant && existant.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser un statut de personne d'une autre organisation.",
      );
    }
    this.statutsPersonne.set(statutPersonne.id, cloneStatutPersonne(statutPersonne));
  }

  lireUnite(ctx: Contexte, uniteId: string): Unite | null {
    assertContexte(ctx);
    const unite = this.unites.get(uniteId);
    if (!unite || unite.organisationId !== ctx.organisationId) {
      return null;
    }
    return cloneUnite(unite);
  }

  trouverUniteParNom(ctx: Contexte, nom: string): Unite | null {
    assertContexte(ctx);
    const normalise = nom.trim().toLowerCase();
    for (const unite of this.unites.values()) {
      if (
        unite.organisationId === ctx.organisationId &&
        unite.nom.toLowerCase() === normalise
      ) {
        return cloneUnite(unite);
      }
    }
    return null;
  }

  listerUnites(ctx: Contexte): readonly Unite[] {
    assertContexte(ctx);
    const result: Unite[] = [];
    for (const unite of this.unites.values()) {
      if (unite.organisationId === ctx.organisationId) {
        result.push(cloneUnite(unite));
      }
    }
    return Object.freeze(result);
  }

  enregistrerUnite(ctx: Contexte, unite: Unite): void {
    assertContexte(ctx);
    if (unite.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer une unité pour une autre organisation.",
      );
    }
    const existante = this.unites.get(unite.id);
    if (existante && existante.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser une unité d'une autre organisation.",
      );
    }
    this.unites.set(unite.id, cloneUnite(unite));
  }

  lirePersonne(ctx: Contexte, personneId: string): Personne | null {
    assertContexte(ctx);
    const personne = this.personnes.get(personneId);
    if (!personne || personne.organisationId !== ctx.organisationId) {
      return null;
    }
    return clonePersonne(personne);
  }

  trouverPersonneParReference(ctx: Contexte, reference: string): Personne | null {
    assertContexte(ctx);
    const normalise = reference.trim().toLowerCase();
    for (const personne of this.personnes.values()) {
      if (
        personne.organisationId === ctx.organisationId &&
        personne.reference !== null &&
        personne.reference.toLowerCase() === normalise
      ) {
        return clonePersonne(personne);
      }
    }
    return null;
  }

  listerPersonnes(ctx: Contexte): readonly Personne[] {
    assertContexte(ctx);
    const result: Personne[] = [];
    for (const personne of this.personnes.values()) {
      if (personne.organisationId === ctx.organisationId) {
        result.push(clonePersonne(personne));
      }
    }
    return Object.freeze(result);
  }

  enregistrerPersonne(ctx: Contexte, personne: Personne): void {
    assertContexte(ctx);
    if (personne.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer une fiche personne pour une autre organisation.",
      );
    }
    const existante = this.personnes.get(personne.id);
    if (existante && existante.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser une fiche personne d'une autre organisation.",
      );
    }
    this.personnes.set(personne.id, clonePersonne(personne));
  }

  // --- FinancesScopedStore (Contexte obligatoire en 1er argument) ---

  lireCompte(ctx: Contexte, compteId: string): Compte | null {
    assertContexte(ctx);
    const compte = this.comptes.get(compteId);
    if (!compte || compte.organisationId !== ctx.organisationId) {
      return null;
    }
    return cloneCompte(compte);
  }

  trouverCompteParNom(ctx: Contexte, nom: string): Compte | null {
    assertContexte(ctx);
    const normalise = nom.trim().toLowerCase();
    for (const compte of this.comptes.values()) {
      if (
        compte.organisationId === ctx.organisationId &&
        compte.nom.toLowerCase() === normalise
      ) {
        return cloneCompte(compte);
      }
    }
    return null;
  }

  listerComptes(ctx: Contexte): readonly Compte[] {
    assertContexte(ctx);
    const result: Compte[] = [];
    for (const compte of this.comptes.values()) {
      if (compte.organisationId === ctx.organisationId) {
        result.push(cloneCompte(compte));
      }
    }
    return Object.freeze(result);
  }

  enregistrerCompte(ctx: Contexte, compte: Compte): void {
    assertContexte(ctx);
    if (compte.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer un compte pour une autre organisation.",
      );
    }
    const existant = this.comptes.get(compte.id);
    if (existant && existant.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser un compte d'une autre organisation.",
      );
    }
    this.comptes.set(compte.id, cloneCompte(compte));
  }

  lireMouvement(ctx: Contexte, mouvementId: string): Mouvement | null {
    assertContexte(ctx);
    const mouvement = this.mouvements.get(mouvementId);
    if (!mouvement || mouvement.organisationId !== ctx.organisationId) {
      return null;
    }
    return cloneMouvement(mouvement);
  }

  listerMouvements(ctx: Contexte, filtre?: FiltreMouvements): readonly Mouvement[] {
    assertContexte(ctx);
    const result: Mouvement[] = [];
    for (const m of this.mouvements.values()) {
      if (m.organisationId !== ctx.organisationId) {
        continue;
      }
      if (filtre?.compteId !== undefined && m.compteId !== filtre.compteId) {
        continue;
      }
      if (filtre?.statut !== undefined && m.statut !== filtre.statut) {
        continue;
      }
      if (filtre?.jusquAu !== undefined && m.dateMetier > filtre.jusquAu) {
        continue;
      }
      result.push(cloneMouvement(m));
    }
    return Object.freeze(result);
  }

  trouverContreEcriture(ctx: Contexte, mouvementOriginalId: string): Mouvement | null {
    assertContexte(ctx);
    for (const m of this.mouvements.values()) {
      if (
        m.organisationId === ctx.organisationId &&
        m.annuleId === mouvementOriginalId
      ) {
        return cloneMouvement(m);
      }
    }
    return null;
  }

  enregistrerMouvement(ctx: Contexte, mouvement: Mouvement): void {
    assertContexte(ctx);
    if (mouvement.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer un mouvement pour une autre organisation.",
      );
    }
    const existant = this.mouvements.get(mouvement.id);
    if (existant && existant.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser un mouvement d'une autre organisation.",
      );
    }
    this.mouvements.set(mouvement.id, cloneMouvement(mouvement));
  }

  enregistrerMouvementsAtomique(ctx: Contexte, mouvements: readonly Mouvement[]): void {
    assertContexte(ctx);
    for (const mouvement of mouvements) {
      if (mouvement.organisationId !== ctx.organisationId) {
        throw new ValidationError(
          "Impossible d'enregistrer un mouvement pour une autre organisation.",
        );
      }
      const existant = this.mouvements.get(mouvement.id);
      if (existant && existant.organisationId !== ctx.organisationId) {
        throw new ValidationError(
          "Impossible d'écraser un mouvement d'une autre organisation.",
        );
      }
    }
    for (const mouvement of mouvements) {
      this.mouvements.set(mouvement.id, cloneMouvement(mouvement));
    }
  }

  lireCategorie(ctx: Contexte, categorieId: string): CategorieOperation | null {
    assertContexte(ctx);
    const cat = this.categories.get(categorieId);
    if (!cat || cat.organisationId !== ctx.organisationId) {
      return null;
    }
    return cloneCategorie(cat);
  }

  trouverCategorieParNom(
    ctx: Contexte,
    type: TypeOperation,
    nom: string,
  ): CategorieOperation | null {
    assertContexte(ctx);
    const normalise = nom.trim().toLowerCase();
    for (const cat of this.categories.values()) {
      if (
        cat.organisationId === ctx.organisationId &&
        cat.type === type &&
        cat.nom.toLowerCase() === normalise
      ) {
        return cloneCategorie(cat);
      }
    }
    return null;
  }

  listerCategories(ctx: Contexte, type?: TypeOperation): readonly CategorieOperation[] {
    assertContexte(ctx);
    const result: CategorieOperation[] = [];
    for (const cat of this.categories.values()) {
      if (cat.organisationId !== ctx.organisationId) {
        continue;
      }
      if (type !== undefined && cat.type !== type) {
        continue;
      }
      result.push(cloneCategorie(cat));
    }
    return Object.freeze(result);
  }

  enregistrerCategorie(ctx: Contexte, categorie: CategorieOperation): void {
    assertContexte(ctx);
    if (categorie.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer une catégorie pour une autre organisation.",
      );
    }
    const existante = this.categories.get(categorie.id);
    if (existante && existante.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser une catégorie d'une autre organisation.",
      );
    }
    this.categories.set(categorie.id, cloneCategorie(categorie));
  }

  lireOperation(ctx: Contexte, operationId: string): OperationFinanciere | null {
    assertContexte(ctx);
    const op = this.operations.get(operationId);
    if (!op || op.organisationId !== ctx.organisationId) {
      return null;
    }
    return cloneOperation(op);
  }

  listerOperations(ctx: Contexte, type?: TypeOperation): readonly OperationFinanciere[] {
    assertContexte(ctx);
    const result: OperationFinanciere[] = [];
    for (const op of this.operations.values()) {
      if (op.organisationId !== ctx.organisationId) {
        continue;
      }
      if (type !== undefined && op.type !== type) {
        continue;
      }
      result.push(cloneOperation(op));
    }
    return Object.freeze(result);
  }

  enregistrerOperation(ctx: Contexte, operation: OperationFinanciere): void {
    assertContexte(ctx);
    if (operation.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer une opération pour une autre organisation.",
      );
    }
    const existante = this.operations.get(operation.id);
    if (existante && existante.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser une opération d'une autre organisation.",
      );
    }
    this.operations.set(operation.id, cloneOperation(operation));
  }

  lireObligation(ctx: Contexte, obligationId: string): Obligation | null {
    assertContexte(ctx);
    const ob = this.obligations.get(obligationId);
    if (!ob || ob.organisationId !== ctx.organisationId) {
      return null;
    }
    return cloneObligation(ob);
  }

  listerObligations(ctx: Contexte): readonly Obligation[] {
    assertContexte(ctx);
    const result: Obligation[] = [];
    for (const ob of this.obligations.values()) {
      if (ob.organisationId === ctx.organisationId) {
        result.push(cloneObligation(ob));
      }
    }
    return Object.freeze(result);
  }

  enregistrerObligation(ctx: Contexte, obligation: Obligation): void {
    assertContexte(ctx);
    if (obligation.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer une obligation pour une autre organisation.",
      );
    }
    const existante = this.obligations.get(obligation.id);
    if (existante && existante.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser une obligation d'une autre organisation.",
      );
    }
    this.obligations.set(obligation.id, cloneObligation(obligation));
  }

  listerReglementsObligation(
    ctx: Contexte,
    obligationId: string,
  ): readonly ReglementObligation[] {
    assertContexte(ctx);
    const result: ReglementObligation[] = [];
    for (const reg of this.reglements.values()) {
      if (
        reg.organisationId === ctx.organisationId &&
        reg.obligationId === obligationId
      ) {
        result.push(cloneReglement(reg));
      }
    }
    return Object.freeze(result);
  }

  enregistrerReglementObligation(
    ctx: Contexte,
    reglement: ReglementObligation,
  ): void {
    assertContexte(ctx);
    if (reglement.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'enregistrer un règlement pour une autre organisation.",
      );
    }
    const existant = this.reglements.get(reglement.id);
    if (existant && existant.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écraser un règlement d'une autre organisation.",
      );
    }
    this.reglements.set(reglement.id, cloneReglement(reglement));
  }

  // --- AuditScopedStore (Contexte obligatoire en 1er argument) ---

  ajouterEntree(ctx: Contexte, entree: AuditEntry): void {
    assertContexte(ctx);
    if (entree.organisationId !== ctx.organisationId) {
      throw new ValidationError(
        "Impossible d'écrire une entrée d'audit pour une autre organisation.",
      );
    }
    this.auditEntries.push(cloneAudit(entree));
  }

  listerEntrees(ctx: Contexte): readonly AuditEntry[] {
    assertContexte(ctx);
    return Object.freeze(
      this.auditEntries
        .filter((entry) => entry.organisationId === ctx.organisationId)
        .map(cloneAudit),
    );
  }

  private aDejaEteMembre(organisationId: string, utilisateurId: string): boolean {
    for (const adhesion of this.adhesions.values()) {
      if (
        adhesion.organisationId === organisationId &&
        adhesion.utilisateurId === utilisateurId
      ) {
        return true;
      }
    }
    return false;
  }
}
