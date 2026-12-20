import { type AuditEntry, creerEntreeAudit } from "../../core/audit.js";
import {
  assertContexte,
  type Clock,
  type Contexte,
  creerContexte,
  type IdGenerator,
  systemClock,
  uuidGenerator,
} from "../../core/context.js";
import {
  ConflictError,
  NotFoundError,
  PermissionDeniedError,
  ValidationError,
} from "../../core/errors.js";
import {
  estSousEnsemblePermissions,
  exigerPermission,
  PERMISSION_SET,
  type Permission,
  ROLES_INITIAUX,
  type RoleNomInitial,
} from "../../core/permissions.js";
import type {
  AuditScopedStore,
  OrganisationStore,
} from "../../storage/contracts.js";
import type { Adhesion, Organisation, Role, Utilisateur } from "./models.js";

function exigerTexteNonVide(valeur: string, champ: string): string {
  if (typeof valeur !== "string" || valeur.trim().length === 0) {
    throw new ValidationError(`Le champ « ${champ} » est obligatoire.`);
  }
  return valeur.trim();
}

export interface BootstrapResult {
  readonly organisation: Organisation;
  readonly utilisateur: Utilisateur;
  readonly adhesion: Adhesion;
  readonly roles: readonly Role[];
  readonly contexte: Contexte;
}

/**
 * Service métier V0.1 : organisations, utilisateurs, adhésions, rôles, permissions et audit.
 * Aucune dépendance à HTTP/Express/ORM.
 */
export class OrganisationService {
  private readonly store: OrganisationStore;
  private readonly auditStore: AuditScopedStore;
  private readonly clock: Clock;
  private readonly idGen: IdGenerator;

  constructor(
    store: OrganisationStore,
    auditStore: AuditScopedStore,
    options?: { clock?: Clock; idGenerator?: IdGenerator },
  ) {
    this.store = store;
    this.auditStore = auditStore;
    this.clock = options?.clock ?? systemClock;
    this.idGen = options?.idGenerator ?? uuidGenerator;
  }

  /** Crée un compte utilisateur global (distinct d'une fiche personne). */
  creerUtilisateur(identifiant: string, nom: string): Utilisateur {
    const cleanIdentifiant = exigerTexteNonVide(identifiant, "identifiant").toLowerCase();
    const cleanNom = exigerTexteNonVide(nom, "nom");

    if (this.store.trouverUtilisateurParIdentifiant(cleanIdentifiant)) {
      throw new ConflictError("Cet identifiant est déjà utilisé.");
    }

    const utilisateur: Utilisateur = Object.freeze({
      id: this.idGen.nextId(),
      identifiant: cleanIdentifiant,
      nom: cleanNom,
      actif: true,
      creeLe: this.clock.now().toISOString(),
    });
    this.store.enregistrerUtilisateur(utilisateur);
    return utilisateur;
  }

  /** Amorce une organisation avec les 4 rôles initiaux et un administrateur actif. */
  bootstrapOrganisation(params: {
    nom: string;
    secteur: string;
    administrateurId?: string;
    identifiantAdmin?: string;
    nomAdmin?: string;
  }): BootstrapResult {
    const nomOrg = exigerTexteNonVide(params.nom, "nom");
    const secteur = exigerTexteNonVide(params.secteur, "secteur");
    const maintenant = this.clock.now();
    const horodatage = maintenant.toISOString();

    let admin: Utilisateur;
    if (params.administrateurId) {
      const existant = this.store.trouverUtilisateur(params.administrateurId);
      if (!existant || !existant.actif) {
        throw new NotFoundError("Administrateur introuvable.");
      }
      admin = existant;
    } else {
      const identifiantAdmin = exigerTexteNonVide(
        params.identifiantAdmin ?? "",
        "identifiantAdmin",
      ).toLowerCase();
      const nomAdmin = exigerTexteNonVide(params.nomAdmin ?? "", "nomAdmin");
      if (this.store.trouverUtilisateurParIdentifiant(identifiantAdmin)) {
        throw new ConflictError("Cet identifiant est déjà utilisé.");
      }
      admin = Object.freeze({
        id: this.idGen.nextId(),
        identifiant: identifiantAdmin,
        nom: nomAdmin,
        actif: true,
        creeLe: horodatage,
      });
    }

    const organisation: Organisation = Object.freeze({
      id: this.idGen.nextId(),
      nom: nomOrg,
      secteur,
      active: true,
      creeeLe: horodatage,
    });

    const roles: Role[] = (Object.keys(ROLES_INITIAUX) as RoleNomInitial[]).map(
      (roleNom) =>
        Object.freeze({
          id: this.idGen.nextId(),
          organisationId: organisation.id,
          nom: roleNom,
          permissions: new Set<Permission>(ROLES_INITIAUX[roleNom]),
          systeme: true,
          creeLe: horodatage,
        }),
    );

    const roleAdmin = roles.find((r) => r.nom === "administrateur");
    if (!roleAdmin) {
      throw new ValidationError("Rôle administrateur manquant.");
    }

    const adhesion: Adhesion = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: organisation.id,
      utilisateurId: admin.id,
      roleId: roleAdmin.id,
      active: true,
      creeeLe: horodatage,
      retireeLe: null,
    });

    const contexte = creerContexte(organisation.id, admin.id);
    const entreeAudit = creerEntreeAudit({
      id: this.idGen.nextId(),
      ctx: contexte,
      action: "organisation.creee",
      cibleType: "organisation",
      cibleId: organisation.id,
      details: { nom: organisation.nom, secteur: organisation.secteur },
      horodatage: maintenant,
    });

    this.store.enregistrerOrganisationBootstrap(
      organisation,
      roles,
      admin,
      adhesion,
      entreeAudit,
    );

    return Object.freeze({
      organisation,
      utilisateur: admin,
      adhesion,
      roles: Object.freeze(roles),
      contexte,
    });
  }

  /** Ouvre un contexte vérifié après contrôle de l'organisation, du compte et de l'adhésion. */
  ouvrirContexte(organisationId: string, utilisateurId: string): Contexte {
    const ctx = creerContexte(organisationId, utilisateurId);
    this.resoudrePermissionsActives(ctx);
    return ctx;
  }

  /** Vérifie que l'acteur du contexte possède la permission demandée (refus par défaut). */
  verifierPermission(ctx: Contexte, permission: Permission): ReadonlySet<Permission> {
    assertContexte(ctx);
    const permissions = this.resoudrePermissionsActives(ctx);
    exigerPermission(permissions, permission);
    return permissions;
  }

  listerOrganisationsUtilisateur(utilisateurId: string): readonly Organisation[] {
    return this.store.listerOrganisationsUtilisateur(utilisateurId);
  }

  lireOrganisation(ctx: Contexte): Organisation {
    this.verifierPermission(ctx, "organisation.lire");
    const org = this.store.lireOrganisation(ctx);
    if (!org) {
      throw new NotFoundError("Organisation introuvable.");
    }
    return org;
  }

  modifierOrganisation(
    ctx: Contexte,
    patch: { nom?: string; secteur?: string },
  ): Organisation {
    this.verifierPermission(ctx, "organisation.modifier");
    const org = this.store.lireOrganisation(ctx);
    if (!org) {
      throw new NotFoundError("Organisation introuvable.");
    }

    const miseAJour: Organisation = Object.freeze({
      ...org,
      nom: patch.nom !== undefined ? exigerTexteNonVide(patch.nom, "nom") : org.nom,
      secteur:
        patch.secteur !== undefined
          ? exigerTexteNonVide(patch.secteur, "secteur")
          : org.secteur,
    });
    this.store.enregistrerOrganisation(ctx, miseAJour);
    this.auditer(ctx, "organisation.modifiee", "organisation", miseAJour.id, {
      nom: miseAJour.nom,
      secteur: miseAJour.secteur,
    });
    return miseAJour;
  }

  creerRole(
    ctx: Contexte,
    nom: string,
    permissions: readonly Permission[],
  ): Role {
    const permissionsActeur = this.verifierPermission(ctx, "acces.gerer");
    const cleanNom = exigerTexteNonVide(nom, "nom");

    if (this.store.trouverRoleParNom(ctx, cleanNom)) {
      throw new ConflictError("Un rôle portant ce nom existe déjà dans cette organisation.");
    }

    const perms = new Set<Permission>();
    for (const perm of permissions) {
      if (!PERMISSION_SET.has(perm)) {
        throw new ValidationError(`Permission inconnue : ${perm}.`);
      }
      perms.add(perm);
    }

    if (!estSousEnsemblePermissions(perms, permissionsActeur)) {
      throw new PermissionDeniedError(
        "Impossible de créer un rôle avec des permissions non détenues.",
      );
    }

    const role: Role = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      nom: cleanNom,
      permissions: perms,
      systeme: false,
      creeLe: this.clock.now().toISOString(),
    });
    this.store.enregistrerRole(ctx, role);
    this.auditer(ctx, "role.cree", "role", role.id, {
      nom: role.nom,
      nombrePermissions: perms.size,
    });
    return role;
  }

  listerRoles(ctx: Contexte): readonly Role[] {
    this.verifierPermission(ctx, "acces.lire");
    return this.store.listerRoles(ctx);
  }

  lireRole(ctx: Contexte, roleId: string): Role {
    this.verifierPermission(ctx, "acces.lire");
    const role = this.store.lireRole(ctx, roleId);
    if (!role) {
      throw new NotFoundError("Rôle introuvable.");
    }
    return role;
  }

  ajouterMembre(
    ctx: Contexte,
    utilisateurId: string,
    roleId: string,
  ): Adhesion {
    const permissionsActeur = this.verifierPermission(ctx, "acces.gerer");
    const role = this.store.lireRole(ctx, roleId);
    if (!role) {
      throw new NotFoundError("Rôle introuvable.");
    }
    if (!estSousEnsemblePermissions(role.permissions, permissionsActeur)) {
      throw new PermissionDeniedError(
        "Impossible d'attribuer des permissions non détenues.",
      );
    }

    const utilisateur = this.store.trouverUtilisateur(utilisateurId);
    if (!utilisateur || !utilisateur.actif) {
      throw new NotFoundError("Utilisateur introuvable.");
    }

    if (this.store.trouverAdhesionActiveParUtilisateur(ctx, utilisateur.id)) {
      throw new ConflictError("Cet utilisateur est déjà membre actif de l'organisation.");
    }

    const adhesion: Adhesion = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      utilisateurId: utilisateur.id,
      roleId: role.id,
      active: true,
      creeeLe: this.clock.now().toISOString(),
      retireeLe: null,
    });
    this.store.enregistrerAdhesion(ctx, adhesion);
    this.auditer(ctx, "membre.ajoute", "adhesion", adhesion.id, {
      utilisateurId: utilisateur.id,
      roleId: role.id,
    });
    return adhesion;
  }

  changerRoleMembre(
    ctx: Contexte,
    adhesionId: string,
    nouveauRoleId: string,
  ): Adhesion {
    const permissionsActeur = this.verifierPermission(ctx, "acces.gerer");
    const adhesion = this.store.lireAdhesion(ctx, adhesionId);
    if (!adhesion || !adhesion.active) {
      throw new NotFoundError("Adhésion introuvable.");
    }

    const roleActuel = this.store.lireRole(ctx, adhesion.roleId);
    if (roleActuel && !estSousEnsemblePermissions(roleActuel.permissions, permissionsActeur)) {
      throw new PermissionDeniedError(
        "Impossible de modifier le rôle d'un membre détenant des permissions non détenues.",
      );
    }

    const nouveauRole = this.store.lireRole(ctx, nouveauRoleId);
    if (!nouveauRole) {
      throw new NotFoundError("Rôle introuvable.");
    }
    if (!estSousEnsemblePermissions(nouveauRole.permissions, permissionsActeur)) {
      throw new PermissionDeniedError(
        "Impossible d'attribuer des permissions non détenues.",
      );
    }

    if (
      roleActuel &&
      this.estRoleAdministrateur(roleActuel) &&
      !this.estRoleAdministrateur(nouveauRole)
    ) {
      this.exigerAutreAdministrateurActif(ctx, adhesion.utilisateurId);
    }

    const miseAJour: Adhesion = Object.freeze({
      ...adhesion,
      roleId: nouveauRole.id,
    });
    this.store.enregistrerAdhesion(ctx, miseAJour);
    this.auditer(ctx, "membre.role_modifie", "adhesion", miseAJour.id, {
      ancienRoleId: adhesion.roleId,
      nouveauRoleId: nouveauRole.id,
    });
    return miseAJour;
  }

  retirerMembre(ctx: Contexte, adhesionId: string): Adhesion {
    const permissionsActeur = this.verifierPermission(ctx, "acces.gerer");
    const adhesion = this.store.lireAdhesion(ctx, adhesionId);
    if (!adhesion || !adhesion.active) {
      throw new NotFoundError("Adhésion introuvable.");
    }

    const role = this.store.lireRole(ctx, adhesion.roleId);
    if (role && !estSousEnsemblePermissions(role.permissions, permissionsActeur)) {
      throw new PermissionDeniedError(
        "Impossible de retirer un membre détenant des permissions non détenues.",
      );
    }
    if (role && this.estRoleAdministrateur(role)) {
      this.exigerAutreAdministrateurActif(ctx, adhesion.utilisateurId);
    }

    const retiree: Adhesion = Object.freeze({
      ...adhesion,
      active: false,
      retireeLe: this.clock.now().toISOString(),
    });
    this.store.enregistrerAdhesion(ctx, retiree);
    this.auditer(ctx, "membre.retire", "adhesion", retiree.id, {
      utilisateurId: retiree.utilisateurId,
    });
    return retiree;
  }

  desactiverUtilisateur(ctx: Contexte, utilisateurId: string): Utilisateur {
    const permissionsActeur = this.verifierPermission(ctx, "acces.gerer");
    const adhesionActive = this.store.trouverAdhesionActiveParUtilisateur(
      ctx,
      utilisateurId,
    );
    if (!adhesionActive) {
      throw new NotFoundError("Utilisateur introuvable.");
    }

    const utilisateur = this.store.lireUtilisateurDansOrganisation(ctx, utilisateurId);
    if (!utilisateur) {
      throw new NotFoundError("Utilisateur introuvable.");
    }
    if (!utilisateur.actif) {
      return utilisateur;
    }

    const role = this.store.lireRole(ctx, adhesionActive.roleId);
    if (role && !estSousEnsemblePermissions(role.permissions, permissionsActeur)) {
      throw new PermissionDeniedError(
        "Impossible de désactiver un membre détenant des permissions non détenues.",
      );
    }
    if (role && this.estRoleAdministrateur(role)) {
      this.exigerAutreAdministrateurActif(ctx, utilisateurId);
    }

    const organisationsActives = this.store.listerOrganisationsUtilisateur(utilisateurId);
    if (organisationsActives.some((org) => org.id !== ctx.organisationId)) {
      throw new PermissionDeniedError(
        "Désactivation globale refusée : retirez l'adhésion de cette organisation.",
      );
    }

    const desactive: Utilisateur = Object.freeze({
      ...utilisateur,
      actif: false,
    });
    this.store.enregistrerUtilisateurDansOrganisation(ctx, desactive);
    this.auditer(ctx, "utilisateur.desactive", "utilisateur", desactive.id, {});
    return desactive;
  }

  listerMembres(ctx: Contexte): readonly Adhesion[] {
    this.verifierPermission(ctx, "acces.lire");
    return this.store.listerAdhesions(ctx);
  }

  lireMembre(ctx: Contexte, adhesionId: string): Adhesion {
    this.verifierPermission(ctx, "acces.lire");
    const adhesion = this.store.lireAdhesion(ctx, adhesionId);
    if (!adhesion) {
      throw new NotFoundError("Adhésion introuvable.");
    }
    return adhesion;
  }

  listerAudit(ctx: Contexte): readonly AuditEntry[] {
    this.verifierPermission(ctx, "audit.lire");
    return this.auditStore.listerEntrees(ctx);
  }

  private resoudrePermissionsActives(ctx: Contexte): ReadonlySet<Permission> {
    const org = this.store.trouverOrganisationPourAcces(ctx.organisationId);
    if (!org || !org.active) {
      throw new PermissionDeniedError("Accès refusé.");
    }
    const utilisateur = this.store.trouverUtilisateur(ctx.utilisateurId);
    if (!utilisateur || !utilisateur.actif) {
      throw new PermissionDeniedError("Accès refusé.");
    }
    const adhesion = this.store.trouverAdhesionActivePourAcces(
      ctx.organisationId,
      ctx.utilisateurId,
    );
    if (!adhesion || !adhesion.active) {
      throw new PermissionDeniedError("Accès refusé.");
    }
    const role = this.store.lireRole(ctx, adhesion.roleId);
    if (!role) {
      throw new PermissionDeniedError("Accès refusé.");
    }
    return role.permissions;
  }

  private estRoleAdministrateur(role: Role): boolean {
    return role.permissions.has("acces.gerer");
  }

  private exigerAutreAdministrateurActif(
    ctx: Contexte,
    utilisateurExcluId: string,
  ): void {
    const adhesions = this.store.listerAdhesions(ctx);
    for (const adhesion of adhesions) {
      if (!adhesion.active || adhesion.utilisateurId === utilisateurExcluId) {
        continue;
      }
      const user = this.store.lireUtilisateurDansOrganisation(
        ctx,
        adhesion.utilisateurId,
      );
      if (!user || !user.actif) {
        continue;
      }
      const role = this.store.lireRole(ctx, adhesion.roleId);
      if (role && this.estRoleAdministrateur(role)) {
        return;
      }
    }
    throw new ValidationError(
      "Une organisation doit conserver au moins un administrateur actif.",
    );
  }

  private auditer(
    ctx: Contexte,
    action: string,
    cibleType: string,
    cibleId: string,
    details: Readonly<Record<string, string | number | boolean | null>>,
  ): void {
    const entree = creerEntreeAudit({
      id: this.idGen.nextId(),
      ctx,
      action,
      cibleType,
      cibleId,
      details,
      horodatage: this.clock.now(),
    });
    this.auditStore.ajouterEntree(ctx, entree);
  }
}
