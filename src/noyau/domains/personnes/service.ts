import { creerEntreeAudit } from "../../core/audit.js";
import {
  type Clock,
  type Contexte,
  type IdGenerator,
  systemClock,
  uuidGenerator,
} from "../../core/context.js";
import { ConflictError, NotFoundError, ValidationError } from "../../core/errors.js";
import type {
  AuditScopedStore,
  PersonnesScopedStore,
} from "../../storage/contracts.js";
import type { OrganisationService } from "../organisations/service.js";
import {
  type AttributValeur,
  type Personne,
  type StatutPersonne,
  type TypePersonne,
  type Unite,
  VOCABULAIRE_DEFAUT,
  type VocabulaireOrganisation,
} from "./models.js";

function exigerTexteNonVide(valeur: string, champ: string): string {
  if (typeof valeur !== "string" || valeur.trim().length === 0) {
    throw new ValidationError(`Le champ « ${champ} » est obligatoire.`);
  }
  return valeur.trim();
}

function normaliserTexteOptionnel(valeur: string | null | undefined): string | null {
  if (valeur === undefined || valeur === null) {
    return null;
  }
  const clean = valeur.trim();
  return clean.length > 0 ? clean : null;
}

function normaliserAttributs(
  attributs?: Readonly<Record<string, AttributValeur>>,
): Readonly<Record<string, AttributValeur>> {
  if (!attributs) {
    return Object.freeze({});
  }
  const copie: Record<string, AttributValeur> = {};
  for (const [cle, val] of Object.entries(attributs)) {
    const cleanCle = exigerTexteNonVide(cle, "attribut");
    if (
      val !== null &&
      typeof val !== "string" &&
      typeof val !== "number" &&
      typeof val !== "boolean"
    ) {
      throw new ValidationError(`Valeur d'attribut invalide pour « ${cleanCle} ».`);
    }
    if (typeof val === "number" && !Number.isFinite(val)) {
      throw new ValidationError(`Nombre invalide pour l'attribut « ${cleanCle} ».`);
    }
    copie[cleanCle] = val;
  }
  return Object.freeze(copie);
}

/**
 * Service métier V0.2 : registre de personnes, unités structurelles, types et statuts
 * configurables, archivage et vocabulaire réglable par organisation.
 */
export class PersonnesService {
  private readonly store: PersonnesScopedStore;
  private readonly auditStore: AuditScopedStore;
  private readonly orgService: OrganisationService;
  private readonly clock: Clock;
  private readonly idGen: IdGenerator;

  constructor(
    store: PersonnesScopedStore,
    auditStore: AuditScopedStore,
    orgService: OrganisationService,
    options?: { clock?: Clock; idGenerator?: IdGenerator },
  ) {
    this.store = store;
    this.auditStore = auditStore;
    this.orgService = orgService;
    this.clock = options?.clock ?? systemClock;
    this.idGen = options?.idGenerator ?? uuidGenerator;
  }

  // --- Vocabulaire réglable ---

  lireVocabulaire(ctx: Contexte): VocabulaireOrganisation {
    this.orgService.verifierPermission(ctx, "personnes.lire");
    const existant = this.store.lireVocabulaire(ctx);
    if (existant) {
      return existant;
    }
    return Object.freeze({
      organisationId: ctx.organisationId,
      ...VOCABULAIRE_DEFAUT,
      modifieLe: null,
    });
  }

  configurerVocabulaire(
    ctx: Contexte,
    patch: {
      personneSingulier?: string;
      personnePluriel?: string;
      uniteSingulier?: string;
      unitePluriel?: string;
    },
  ): VocabulaireOrganisation {
    this.orgService.verifierPermission(ctx, "organisation.modifier");
    const courant = this.store.lireVocabulaire(ctx) ?? {
      organisationId: ctx.organisationId,
      ...VOCABULAIRE_DEFAUT,
      modifieLe: null,
    };

    const misAJour: VocabulaireOrganisation = Object.freeze({
      organisationId: ctx.organisationId,
      personneSingulier:
        patch.personneSingulier !== undefined
          ? exigerTexteNonVide(patch.personneSingulier, "personneSingulier")
          : courant.personneSingulier,
      personnePluriel:
        patch.personnePluriel !== undefined
          ? exigerTexteNonVide(patch.personnePluriel, "personnePluriel")
          : courant.personnePluriel,
      uniteSingulier:
        patch.uniteSingulier !== undefined
          ? exigerTexteNonVide(patch.uniteSingulier, "uniteSingulier")
          : courant.uniteSingulier,
      unitePluriel:
        patch.unitePluriel !== undefined
          ? exigerTexteNonVide(patch.unitePluriel, "unitePluriel")
          : courant.unitePluriel,
      modifieLe: this.clock.now().toISOString(),
    });

    this.store.enregistrerVocabulaire(ctx, misAJour);
    this.auditer(ctx, "vocabulaire.modifie", "organisation", ctx.organisationId, {
      personneSingulier: misAJour.personneSingulier,
      uniteSingulier: misAJour.uniteSingulier,
    });
    return misAJour;
  }

  // --- Types configurables ---

  creerTypePersonne(ctx: Contexte, nom: string): TypePersonne {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const cleanNom = exigerTexteNonVide(nom, "nom");

    if (this.store.trouverTypePersonneParNom(ctx, cleanNom)) {
      throw new ConflictError("Ce type de personne existe déjà dans cette organisation.");
    }

    const typePersonne: TypePersonne = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      nom: cleanNom,
      actif: true,
      creeLe: this.clock.now().toISOString(),
    });
    this.store.enregistrerTypePersonne(ctx, typePersonne);
    this.auditer(ctx, "personne_type.cree", "personne_type", typePersonne.id, {
      nom: typePersonne.nom,
    });
    return typePersonne;
  }

  modifierTypePersonne(
    ctx: Contexte,
    typeId: string,
    patch: { nom?: string; actif?: boolean },
  ): TypePersonne {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const existant = this.store.lireTypePersonne(ctx, typeId);
    if (!existant) {
      throw new NotFoundError("Type de personne introuvable.");
    }

    let nouveauNom = existant.nom;
    if (patch.nom !== undefined) {
      nouveauNom = exigerTexteNonVide(patch.nom, "nom");
      const homonyme = this.store.trouverTypePersonneParNom(ctx, nouveauNom);
      if (homonyme && homonyme.id !== existant.id) {
        throw new ConflictError("Ce type de personne existe déjà dans cette organisation.");
      }
    }

    const misAJour: TypePersonne = Object.freeze({
      ...existant,
      nom: nouveauNom,
      actif: patch.actif !== undefined ? patch.actif : existant.actif,
    });
    this.store.enregistrerTypePersonne(ctx, misAJour);
    this.auditer(ctx, "personne_type.modifie", "personne_type", misAJour.id, {
      nom: misAJour.nom,
      actif: misAJour.actif,
    });
    return misAJour;
  }

  lireTypePersonne(ctx: Contexte, typeId: string): TypePersonne {
    this.orgService.verifierPermission(ctx, "personnes.lire");
    const tp = this.store.lireTypePersonne(ctx, typeId);
    if (!tp) {
      throw new NotFoundError("Type de personne introuvable.");
    }
    return tp;
  }

  listerTypesPersonne(ctx: Contexte): readonly TypePersonne[] {
    this.orgService.verifierPermission(ctx, "personnes.lire");
    return this.store.listerTypesPersonne(ctx);
  }

  // --- Statuts configurables ---

  creerStatutPersonne(ctx: Contexte, nom: string): StatutPersonne {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const cleanNom = exigerTexteNonVide(nom, "nom");

    if (this.store.trouverStatutPersonneParNom(ctx, cleanNom)) {
      throw new ConflictError("Ce statut de personne existe déjà dans cette organisation.");
    }

    const statutPersonne: StatutPersonne = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      nom: cleanNom,
      actif: true,
      creeLe: this.clock.now().toISOString(),
    });
    this.store.enregistrerStatutPersonne(ctx, statutPersonne);
    this.auditer(ctx, "personne_statut.cree", "personne_statut", statutPersonne.id, {
      nom: statutPersonne.nom,
    });
    return statutPersonne;
  }

  modifierStatutPersonne(
    ctx: Contexte,
    statutId: string,
    patch: { nom?: string; actif?: boolean },
  ): StatutPersonne {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const existant = this.store.lireStatutPersonne(ctx, statutId);
    if (!existant) {
      throw new NotFoundError("Statut de personne introuvable.");
    }

    let nouveauNom = existant.nom;
    if (patch.nom !== undefined) {
      nouveauNom = exigerTexteNonVide(patch.nom, "nom");
      const homonyme = this.store.trouverStatutPersonneParNom(ctx, nouveauNom);
      if (homonyme && homonyme.id !== existant.id) {
        throw new ConflictError("Ce statut de personne existe déjà dans cette organisation.");
      }
    }

    const misAJour: StatutPersonne = Object.freeze({
      ...existant,
      nom: nouveauNom,
      actif: patch.actif !== undefined ? patch.actif : existant.actif,
    });
    this.store.enregistrerStatutPersonne(ctx, misAJour);
    this.auditer(ctx, "personne_statut.modifie", "personne_statut", misAJour.id, {
      nom: misAJour.nom,
      actif: misAJour.actif,
    });
    return misAJour;
  }

  lireStatutPersonne(ctx: Contexte, statutId: string): StatutPersonne {
    this.orgService.verifierPermission(ctx, "personnes.lire");
    const sp = this.store.lireStatutPersonne(ctx, statutId);
    if (!sp) {
      throw new NotFoundError("Statut de personne introuvable.");
    }
    return sp;
  }

  listerStatutsPersonne(ctx: Contexte): readonly StatutPersonne[] {
    this.orgService.verifierPermission(ctx, "personnes.lire");
    return this.store.listerStatutsPersonne(ctx);
  }

  // --- Unités structurelles ---

  creerUnite(
    ctx: Contexte,
    params: { nom: string; typeUnite: string; parentId?: string | null },
  ): Unite {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const cleanNom = exigerTexteNonVide(params.nom, "nom");
    const cleanType = exigerTexteNonVide(params.typeUnite, "typeUnite");

    if (this.store.trouverUniteParNom(ctx, cleanNom)) {
      throw new ConflictError("Une unité portant ce nom existe déjà dans cette organisation.");
    }

    const parentId = normaliserTexteOptionnel(params.parentId);
    if (parentId !== null) {
      const parent = this.store.lireUnite(ctx, parentId);
      if (!parent) {
        throw new NotFoundError("Unité parente introuvable.");
      }
      if (parent.archivee) {
        throw new ValidationError("Impossible de rattacher une unité à un parent archivé.");
      }
    }

    const unite: Unite = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      nom: cleanNom,
      typeUnite: cleanType,
      parentId,
      archivee: false,
      creeeLe: this.clock.now().toISOString(),
      archiveeLe: null,
    });
    this.store.enregistrerUnite(ctx, unite);
    this.auditer(ctx, "unite.creee", "unite", unite.id, {
      nom: unite.nom,
      typeUnite: unite.typeUnite,
      parentId: unite.parentId,
    });
    return unite;
  }

  modifierUnite(
    ctx: Contexte,
    uniteId: string,
    patch: { nom?: string; typeUnite?: string; parentId?: string | null },
  ): Unite {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const existante = this.store.lireUnite(ctx, uniteId);
    if (!existante) {
      throw new NotFoundError("Unité introuvable.");
    }
    if (existante.archivee) {
      throw new ValidationError("Une unité archivée doit être réactivée avant modification.");
    }

    let nouveauNom = existante.nom;
    if (patch.nom !== undefined) {
      nouveauNom = exigerTexteNonVide(patch.nom, "nom");
      const homonyme = this.store.trouverUniteParNom(ctx, nouveauNom);
      if (homonyme && homonyme.id !== existante.id) {
        throw new ConflictError("Une unité portant ce nom existe déjà dans cette organisation.");
      }
    }

    const nouveauType =
      patch.typeUnite !== undefined
        ? exigerTexteNonVide(patch.typeUnite, "typeUnite")
        : existante.typeUnite;

    let nouveauParentId = existante.parentId;
    if (patch.parentId !== undefined) {
      nouveauParentId = normaliserTexteOptionnel(patch.parentId);
      if (nouveauParentId !== null) {
        this.validerParentUniteSansCycle(ctx, existante.id, nouveauParentId);
      }
    }

    const miseAJour: Unite = Object.freeze({
      ...existante,
      nom: nouveauNom,
      typeUnite: nouveauType,
      parentId: nouveauParentId,
    });
    this.store.enregistrerUnite(ctx, miseAJour);
    this.auditer(ctx, "unite.modifiee", "unite", miseAJour.id, {
      nom: miseAJour.nom,
      parentId: miseAJour.parentId,
    });
    return miseAJour;
  }

  archiverUnite(ctx: Contexte, uniteId: string): Unite {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const existante = this.store.lireUnite(ctx, uniteId);
    if (!existante) {
      throw new NotFoundError("Unité introuvable.");
    }
    if (existante.archivee) {
      throw new ValidationError("Cette unité est déjà archivée.");
    }

    const enfantActif = this.store
      .listerUnites(ctx)
      .some((u) => !u.archivee && u.parentId === existante.id);
    if (enfantActif) {
      throw new ValidationError(
        "Impossible d'archiver une unité possédant des unités enfants actives.",
      );
    }

    const archivee: Unite = Object.freeze({
      ...existante,
      archivee: true,
      archiveeLe: this.clock.now().toISOString(),
    });
    this.store.enregistrerUnite(ctx, archivee);
    this.auditer(ctx, "unite.archivee", "unite", archivee.id, { nom: archivee.nom });
    return archivee;
  }

  reactiverUnite(ctx: Contexte, uniteId: string): Unite {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const existante = this.store.lireUnite(ctx, uniteId);
    if (!existante) {
      throw new NotFoundError("Unité introuvable.");
    }
    if (!existante.archivee) {
      throw new ValidationError("Cette unité n'est pas archivée.");
    }
    if (existante.parentId !== null) {
      const parent = this.store.lireUnite(ctx, existante.parentId);
      if (parent && parent.archivee) {
        throw new ValidationError(
          "Impossible de réactiver une unité dont le parent est archivé.",
        );
      }
    }

    const reactivee: Unite = Object.freeze({
      ...existante,
      archivee: false,
      archiveeLe: null,
    });
    this.store.enregistrerUnite(ctx, reactivee);
    this.auditer(ctx, "unite.reactivee", "unite", reactivee.id, { nom: reactivee.nom });
    return reactivee;
  }

  lireUnite(ctx: Contexte, uniteId: string): Unite {
    this.orgService.verifierPermission(ctx, "personnes.lire");
    const unite = this.store.lireUnite(ctx, uniteId);
    if (!unite) {
      throw new NotFoundError("Unité introuvable.");
    }
    return unite;
  }

  listerUnites(ctx: Contexte, options?: { inclureArchivees?: boolean }): readonly Unite[] {
    this.orgService.verifierPermission(ctx, "personnes.lire");
    const toutes = this.store.listerUnites(ctx);
    if (options?.inclureArchivees) {
      return toutes;
    }
    return Object.freeze(toutes.filter((u) => !u.archivee));
  }

  // --- Registre des personnes ---

  creerPersonne(
    ctx: Contexte,
    params: {
      reference?: string | null;
      nom: string;
      prenom?: string;
      email?: string | null;
      telephone?: string | null;
      typeId: string;
      statutId: string;
      uniteIds?: readonly string[];
      attributs?: Readonly<Record<string, AttributValeur>>;
    },
  ): Personne {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const cleanNom = exigerTexteNonVide(params.nom, "nom");
    const cleanPrenom = params.prenom !== undefined ? params.prenom.trim() : "";
    const reference = normaliserTexteOptionnel(params.reference);
    if (reference !== null && this.store.trouverPersonneParReference(ctx, reference)) {
      throw new ConflictError("Cette référence existe déjà dans cette organisation.");
    }

    this.validerTypeEtStatutActifs(ctx, params.typeId, params.statutId);
    const uniteIds = this.validerUnitesActives(ctx, params.uniteIds ?? []);
    const attributs = normaliserAttributs(params.attributs);

    const personne: Personne = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      reference,
      nom: cleanNom,
      prenom: cleanPrenom,
      email: normaliserTexteOptionnel(params.email),
      telephone: normaliserTexteOptionnel(params.telephone),
      typeId: params.typeId,
      statutId: params.statutId,
      uniteIds,
      attributs,
      archivee: false,
      creeeLe: this.clock.now().toISOString(),
      archiveeLe: null,
    });

    this.store.enregistrerPersonne(ctx, personne);
    this.auditer(ctx, "personne.creee", "personne", personne.id, {
      nom: personne.nom,
      typeId: personne.typeId,
      statutId: personne.statutId,
    });
    return personne;
  }

  modifierPersonne(
    ctx: Contexte,
    personneId: string,
    patch: {
      reference?: string | null;
      nom?: string;
      prenom?: string;
      email?: string | null;
      telephone?: string | null;
      typeId?: string;
      statutId?: string;
      uniteIds?: readonly string[];
      attributs?: Readonly<Record<string, AttributValeur>>;
    },
  ): Personne {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const existante = this.store.lirePersonne(ctx, personneId);
    if (!existante) {
      throw new NotFoundError("Personne introuvable.");
    }
    if (existante.archivee) {
      throw new ValidationError("Une fiche archivée doit être réactivée avant modification.");
    }

    let reference = existante.reference;
    if (patch.reference !== undefined) {
      reference = normaliserTexteOptionnel(patch.reference);
      if (reference !== null) {
        const homonyme = this.store.trouverPersonneParReference(ctx, reference);
        if (homonyme && homonyme.id !== existante.id) {
          throw new ConflictError("Cette référence existe déjà dans cette organisation.");
        }
      }
    }

    const typeId = patch.typeId ?? existante.typeId;
    const statutId = patch.statutId ?? existante.statutId;
    if (patch.typeId !== undefined) {
      this.validerTypeActif(ctx, typeId);
    }
    if (patch.statutId !== undefined) {
      this.validerStatutActif(ctx, statutId);
    }

    const uniteIds =
      patch.uniteIds !== undefined
        ? this.validerUnitesActives(ctx, patch.uniteIds)
        : existante.uniteIds;

    const miseAJour: Personne = Object.freeze({
      ...existante,
      reference,
      nom: patch.nom !== undefined ? exigerTexteNonVide(patch.nom, "nom") : existante.nom,
      prenom: patch.prenom !== undefined ? patch.prenom.trim() : existante.prenom,
      email:
        patch.email !== undefined ? normaliserTexteOptionnel(patch.email) : existante.email,
      telephone:
        patch.telephone !== undefined
          ? normaliserTexteOptionnel(patch.telephone)
          : existante.telephone,
      typeId,
      statutId,
      uniteIds,
      attributs:
        patch.attributs !== undefined
          ? normaliserAttributs(patch.attributs)
          : existante.attributs,
    });

    this.store.enregistrerPersonne(ctx, miseAJour);
    this.auditer(ctx, "personne.modifiee", "personne", miseAJour.id, {
      nom: miseAJour.nom,
      typeId: miseAJour.typeId,
      statutId: miseAJour.statutId,
    });
    return miseAJour;
  }

  archiverPersonne(ctx: Contexte, personneId: string): Personne {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const existante = this.store.lirePersonne(ctx, personneId);
    if (!existante) {
      throw new NotFoundError("Personne introuvable.");
    }
    if (existante.archivee) {
      throw new ValidationError("Cette fiche personne est déjà archivée.");
    }

    const archivee: Personne = Object.freeze({
      ...existante,
      archivee: true,
      archiveeLe: this.clock.now().toISOString(),
    });
    this.store.enregistrerPersonne(ctx, archivee);
    this.auditer(ctx, "personne.archivee", "personne", archivee.id, {
      nom: archivee.nom,
    });
    return archivee;
  }

  reactiverPersonne(ctx: Contexte, personneId: string): Personne {
    this.orgService.verifierPermission(ctx, "personnes.ecrire");
    const existante = this.store.lirePersonne(ctx, personneId);
    if (!existante) {
      throw new NotFoundError("Personne introuvable.");
    }
    if (!existante.archivee) {
      throw new ValidationError("Cette fiche personne n'est pas archivée.");
    }

    const reactivee: Personne = Object.freeze({
      ...existante,
      archivee: false,
      archiveeLe: null,
    });
    this.store.enregistrerPersonne(ctx, reactivee);
    this.auditer(ctx, "personne.reactivee", "personne", reactivee.id, {
      nom: reactivee.nom,
    });
    return reactivee;
  }

  lirePersonne(ctx: Contexte, personneId: string): Personne {
    this.orgService.verifierPermission(ctx, "personnes.lire");
    const personne = this.store.lirePersonne(ctx, personneId);
    if (!personne) {
      throw new NotFoundError("Personne introuvable.");
    }
    return personne;
  }

  listerPersonnes(
    ctx: Contexte,
    filtres?: {
      inclureArchivees?: boolean;
      uniteId?: string;
      typeId?: string;
      statutId?: string;
      recherche?: string;
    },
  ): readonly Personne[] {
    this.orgService.verifierPermission(ctx, "personnes.lire");

    if (filtres?.uniteId !== undefined && !this.store.lireUnite(ctx, filtres.uniteId)) {
      throw new NotFoundError("Unité introuvable.");
    }
    if (
      filtres?.typeId !== undefined &&
      !this.store.lireTypePersonne(ctx, filtres.typeId)
    ) {
      throw new NotFoundError("Type de personne introuvable.");
    }
    if (
      filtres?.statutId !== undefined &&
      !this.store.lireStatutPersonne(ctx, filtres.statutId)
    ) {
      throw new NotFoundError("Statut de personne introuvable.");
    }

    const recherche = filtres?.recherche?.trim().toLowerCase() ?? "";
    const personnes = this.store.listerPersonnes(ctx);

    return Object.freeze(
      personnes.filter((p) => {
        if (!filtres?.inclureArchivees && p.archivee) {
          return false;
        }
        if (filtres?.uniteId !== undefined && !p.uniteIds.includes(filtres.uniteId)) {
          return false;
        }
        if (filtres?.typeId !== undefined && p.typeId !== filtres.typeId) {
          return false;
        }
        if (filtres?.statutId !== undefined && p.statutId !== filtres.statutId) {
          return false;
        }
        if (recherche.length > 0) {
          const champs = [p.nom, p.prenom, p.reference ?? "", p.email ?? ""].join(" ");
          if (!champs.toLowerCase().includes(recherche)) {
            return false;
          }
        }
        return true;
      }),
    );
  }

  // --- Helpers internes ---

  private validerParentUniteSansCycle(
    ctx: Contexte,
    uniteId: string,
    parentId: string,
  ): void {
    if (parentId === uniteId) {
      throw new ValidationError("Une unité ne peut pas être son propre parent.");
    }
    const parent = this.store.lireUnite(ctx, parentId);
    if (!parent) {
      throw new NotFoundError("Unité parente introuvable.");
    }
    if (parent.archivee) {
      throw new ValidationError("Impossible de rattacher une unité à un parent archivé.");
    }

    const visites = new Set<string>([uniteId]);
    let courant: Unite | null = parent;
    while (courant !== null) {
      if (visites.has(courant.id)) {
        throw new ValidationError("Hiérarchie d'unités cyclique interdite.");
      }
      visites.add(courant.id);
      courant = courant.parentId ? this.store.lireUnite(ctx, courant.parentId) : null;
    }
  }

  private validerTypeActif(ctx: Contexte, typeId: string): void {
    const tp = this.store.lireTypePersonne(ctx, typeId);
    if (!tp) {
      throw new NotFoundError("Type de personne introuvable.");
    }
    if (!tp.actif) {
      throw new ValidationError("Ce type de personne est désactivé.");
    }
  }

  private validerStatutActif(ctx: Contexte, statutId: string): void {
    const sp = this.store.lireStatutPersonne(ctx, statutId);
    if (!sp) {
      throw new NotFoundError("Statut de personne introuvable.");
    }
    if (!sp.actif) {
      throw new ValidationError("Ce statut de personne est désactivé.");
    }
  }

  private validerTypeEtStatutActifs(
    ctx: Contexte,
    typeId: string,
    statutId: string,
  ): void {
    this.validerTypeActif(ctx, typeId);
    this.validerStatutActif(ctx, statutId);
  }

  private validerUnitesActives(
    ctx: Contexte,
    uniteIds: readonly string[],
  ): readonly string[] {
    const uniques: string[] = [];
    const vus = new Set<string>();
    for (const uniteId of uniteIds) {
      const cleanId = exigerTexteNonVide(uniteId, "uniteId");
      if (vus.has(cleanId)) {
        continue;
      }
      const unite = this.store.lireUnite(ctx, cleanId);
      if (!unite) {
        throw new NotFoundError("Unité introuvable.");
      }
      if (unite.archivee) {
        throw new ValidationError("Impossible d'affecter une unité archivée.");
      }
      vus.add(cleanId);
      uniques.push(cleanId);
    }
    return Object.freeze(uniques);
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
