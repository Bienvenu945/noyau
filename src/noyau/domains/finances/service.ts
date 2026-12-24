import { creerEntreeAudit } from "../../core/audit.js";
import {
  type Clock,
  type Contexte,
  type IdGenerator,
  systemClock,
  uuidGenerator,
} from "../../core/context.js";
import { ConflictError, NotFoundError, ValidationError } from "../../core/errors.js";
import { Money, normaliserDevise } from "../../core/money.js";
import type {
  AuditScopedStore,
  FinancesScopedStore,
} from "../../storage/contracts.js";
import type { OrganisationService } from "../organisations/service.js";
import {
  type Compte,
  type FiltreMouvements,
  type Mouvement,
  type ResultatChange,
  type ResultatValidation,
  type ResultatVirement,
  type SensMouvement,
  type SoldeCompte,
  TYPES_COMPTE,
  type TypeCompte,
} from "./models.js";

function exigerTexteNonVide(valeur: string, champ: string): string {
  if (typeof valeur !== "string" || valeur.trim().length === 0) {
    throw new ValidationError(`Le champ « ${champ} » est obligatoire.`);
  }
  return valeur.trim();
}

function normaliserDateMetier(dateStr: string): string {
  if (typeof dateStr !== "string") {
    throw new ValidationError("La date métier doit être une chaîne YYYY-MM-DD.");
  }
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new ValidationError(`Format de date métier invalide (YYYY-MM-DD) : "${dateStr}".`);
  }
  const annee = Number(match[1]);
  const mois = Number(match[2]);
  const jour = Number(match[3]);
  const dt = new Date(Date.UTC(annee, mois - 1, jour));
  if (
    dt.getUTCFullYear() !== annee ||
    dt.getUTCMonth() !== mois - 1 ||
    dt.getUTCDate() !== jour
  ) {
    throw new ValidationError(`Date métier calendaire invalide : "${dateStr}".`);
  }
  return trimmed;
}

function dateDuJourUTC(clock: Clock): string {
  return clock.now().toISOString().slice(0, 10);
}

function exigerMoneyPositifPourCompte(montant: Money, deviseCompte: string): Money {
  if (!(montant instanceof Money)) {
    throw new ValidationError("Un objet Money valide est requis.");
  }
  if (montant.devise !== deviseCompte) {
    throw new ValidationError(
      `Devise incompatible : attendu ${deviseCompte}, reçu ${montant.devise}.`,
    );
  }
  if (!montant.estPositif()) {
    throw new ValidationError("Le montant d'un mouvement doit être strictement positif.");
  }
  return montant;
}

/**
 * Calcule un taux de change décimal exact (sans float) : combien d'unités de destination
 * pour 1 unité de source, arrondi à 6 décimales au maximum (zéros finaux supprimés).
 */
function calculerTauxChange(sortie: Money, entree: Money): string {
  const num = entree.minorUnits * 10n ** BigInt(sortie.decimales);
  const den = sortie.minorUnits * 10n ** BigInt(entree.decimales);
  const scale = 1_000_000n;
  const scaled = (num * scale + den / 2n) / den;
  const entiere = scaled / scale;
  const frac = (scaled % scale).toString().padStart(6, "0").replace(/0+$/, "");
  return frac.length > 0 ? `${entiere.toString()}.${frac}` : entiere.toString();
}

export interface CreerCompteInput {
  readonly nom: string;
  readonly type: TypeCompte;
  readonly devise: string;
  readonly ouverture?: {
    readonly montant: Money;
    readonly dateMetier: string;
    readonly libelle?: string;
  };
}

export interface CreerBrouillonInput {
  readonly compteId: string;
  readonly sens: SensMouvement;
  readonly montant: Money;
  readonly dateMetier: string;
  readonly libelle: string;
}

export interface ModifierBrouillonInput {
  readonly sens?: SensMouvement;
  readonly montant?: Money;
  readonly dateMetier?: string;
  readonly libelle?: string;
}

export interface OuvertureInput {
  readonly compteId: string;
  readonly montant: Money;
  readonly dateMetier: string;
  readonly libelle?: string;
}

export interface VirementInput {
  readonly compteSourceId: string;
  readonly compteDestinationId: string;
  readonly montant: Money;
  readonly dateMetier: string;
  readonly libelle?: string;
}

export interface ChangeInput {
  readonly compteSourceId: string;
  readonly compteDestinationId: string;
  readonly montantSortie: Money;
  readonly montantEntree: Money;
  readonly dateMetier: string;
  readonly libelle?: string;
}

/**
 * Service métier V0.3 : comptes, journal des mouvements (brouillon, validation,
 * ouverture, contre-écriture, virement, change) et calcul de solde à une date.
 */
export class FinancesService {
  private readonly store: FinancesScopedStore;
  private readonly auditStore: AuditScopedStore;
  private readonly orgService: OrganisationService;
  private readonly clock: Clock;
  private readonly idGen: IdGenerator;

  constructor(
    store: FinancesScopedStore,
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

  private auditer(
    ctx: Contexte,
    action: string,
    cibleType: string,
    cibleId: string,
    details?: Readonly<Record<string, string | number | boolean | null>>,
  ): void {
    this.auditStore.ajouterEntree(
      ctx,
      creerEntreeAudit({
        id: this.idGen.nextId(),
        ctx,
        action,
        cibleType,
        cibleId,
        details,
        horodatage: this.clock.now(),
      }),
    );
  }

  private exigerCompteActif(ctx: Contexte, compteId: string): Compte {
    const compte = this.store.lireCompte(ctx, compteId);
    if (!compte) {
      throw new NotFoundError("Compte introuvable.");
    }
    if (!compte.actif) {
      throw new ValidationError("Opération refusée : ce compte est désactivé.");
    }
    return compte;
  }

  private calculerSoldeInterne(
    ctx: Contexte,
    compte: Compte,
    jusquAu?: string,
  ): SoldeCompte {
    const dateRef = jusquAu !== undefined ? normaliserDateMetier(jusquAu) : null;
    const mouvements = this.store.listerMouvements(ctx, {
      compteId: compte.id,
      statut: "valide",
      jusquAu: dateRef ?? undefined,
    });

    let totalEntrees = Money.zero(compte.devise);
    let totalSorties = Money.zero(compte.devise);

    for (const m of mouvements) {
      if (m.sens === "entree") {
        totalEntrees = totalEntrees.plus(m.montant);
      } else {
        totalSorties = totalSorties.plus(m.montant);
      }
    }

    const solde = totalEntrees.moins(totalSorties);
    const soldeNegatifSignale = compte.type === "caisse" && solde.estNegatif();

    return Object.freeze({
      compteId: compte.id,
      devise: compte.devise,
      dateReference: dateRef,
      solde,
      totalEntrees,
      totalSorties,
      nombreMouvementsValides: mouvements.length,
      soldeNegatifSignale,
    });
  }

  private enregistrerOuvertureInterne(
    ctx: Contexte,
    compte: Compte,
    montant: Money,
    dateMetier: string,
    libelle?: string,
  ): Mouvement {
    exigerMoneyPositifPourCompte(montant, compte.devise);
    const dateNorm = normaliserDateMetier(dateMetier);

    const existants = this.store.listerMouvements(ctx, { compteId: compte.id });
    if (existants.some((m) => m.source === "ouverture")) {
      throw new ConflictError("Ce compte possède déjà un mouvement d'ouverture.");
    }

    const nowIso = this.clock.now().toISOString();
    const mouvement: Mouvement = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      compteId: compte.id,
      sens: "entree",
      montant,
      devise: compte.devise,
      dateMetier: dateNorm,
      creeLe: nowIso,
      valideLe: nowIso,
      statut: "valide",
      source: "ouverture",
      libelle: libelle ? exigerTexteNonVide(libelle, "libellé") : "Solde d'ouverture",
      motif: null,
      annuleId: null,
      lotId: null,
      tauxChange: null,
    });

    this.store.enregistrerMouvement(ctx, mouvement);
    this.auditer(ctx, "finances.ouverture.enregistree", "mouvement", mouvement.id, {
      compteId: compte.id,
      montant: montant.toString(),
      dateMetier: dateNorm,
    });
    return mouvement;
  }

  creerCompte(ctx: Contexte, input: CreerCompteInput): Compte {
    this.orgService.verifierPermission(ctx, "finances.ecrire");
    if (input.ouverture && !input.ouverture.montant.estZero()) {
      this.orgService.verifierPermission(ctx, "finances.valider");
    }

    const nom = exigerTexteNonVide(input.nom, "nom");
    if (!TYPES_COMPTE.includes(input.type)) {
      throw new ValidationError(`Type de compte invalide : "${input.type}".`);
    }
    const devise = normaliserDevise(input.devise);

    if (this.store.trouverCompteParNom(ctx, nom)) {
      throw new ConflictError(`Un compte nommé « ${nom} » existe déjà.`);
    }

    const compte: Compte = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      nom,
      type: input.type,
      devise,
      actif: true,
      creeLe: this.clock.now().toISOString(),
      desactiveLe: null,
    });

    this.store.enregistrerCompte(ctx, compte);
    this.auditer(ctx, "finances.compte.cree", "compte", compte.id, {
      nom,
      type: compte.type,
      devise,
    });

    if (input.ouverture) {
      if (!(input.ouverture.montant instanceof Money)) {
        throw new ValidationError("Le montant d'ouverture doit être un Money.");
      }
      if (input.ouverture.montant.devise !== devise) {
        throw new ValidationError(
          `Devise d'ouverture incompatible : attendu ${devise}, reçu ${input.ouverture.montant.devise}.`,
        );
      }
      if (input.ouverture.montant.estNegatif()) {
        throw new ValidationError("Le montant d'ouverture ne peut pas être négatif.");
      }
      if (input.ouverture.montant.estPositif()) {
        this.enregistrerOuvertureInterne(
          ctx,
          compte,
          input.ouverture.montant,
          input.ouverture.dateMetier,
          input.ouverture.libelle,
        );
      }
    }

    return compte;
  }

  lireCompte(ctx: Contexte, compteId: string): Compte {
    this.orgService.verifierPermission(ctx, "finances.lire");
    const compte = this.store.lireCompte(ctx, compteId);
    if (!compte) {
      throw new NotFoundError("Compte introuvable.");
    }
    return compte;
  }

  listerComptes(ctx: Contexte): readonly Compte[] {
    this.orgService.verifierPermission(ctx, "finances.lire");
    return this.store.listerComptes(ctx);
  }

  desactiverCompte(ctx: Contexte, compteId: string): Compte {
    this.orgService.verifierPermission(ctx, "finances.ecrire");
    const compte = this.store.lireCompte(ctx, compteId);
    if (!compte) {
      throw new NotFoundError("Compte introuvable.");
    }
    if (!compte.actif) {
      throw new ConflictError("Ce compte est déjà désactivé.");
    }

    const maj: Compte = Object.freeze({
      ...compte,
      actif: false,
      desactiveLe: this.clock.now().toISOString(),
    });
    this.store.enregistrerCompte(ctx, maj);
    this.auditer(ctx, "finances.compte.desactive", "compte", maj.id, {
      nom: maj.nom,
    });
    return maj;
  }

  enregistrerOuverture(ctx: Contexte, input: OuvertureInput): Mouvement {
    this.orgService.verifierPermission(ctx, "finances.valider");
    const compte = this.exigerCompteActif(ctx, input.compteId);
    return this.enregistrerOuvertureInterne(
      ctx,
      compte,
      input.montant,
      input.dateMetier,
      input.libelle,
    );
  }

  creerBrouillon(ctx: Contexte, input: CreerBrouillonInput): Mouvement {
    this.orgService.verifierPermission(ctx, "finances.ecrire");
    const compte = this.exigerCompteActif(ctx, input.compteId);
    if (input.sens !== "entree" && input.sens !== "sortie") {
      throw new ValidationError(`Sens de mouvement invalide : "${input.sens}".`);
    }
    exigerMoneyPositifPourCompte(input.montant, compte.devise);
    const dateMetier = normaliserDateMetier(input.dateMetier);
    const libelle = exigerTexteNonVide(input.libelle, "libellé");

    const mouvement: Mouvement = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      compteId: compte.id,
      sens: input.sens,
      montant: input.montant,
      devise: compte.devise,
      dateMetier,
      creeLe: this.clock.now().toISOString(),
      valideLe: null,
      statut: "brouillon",
      source: "manuel",
      libelle,
      motif: null,
      annuleId: null,
      lotId: null,
      tauxChange: null,
    });

    this.store.enregistrerMouvement(ctx, mouvement);
    this.auditer(ctx, "finances.mouvement.brouillon_cree", "mouvement", mouvement.id, {
      compteId: compte.id,
      sens: mouvement.sens,
      montant: mouvement.montant.toString(),
      dateMetier,
    });
    return mouvement;
  }

  modifierBrouillon(
    ctx: Contexte,
    mouvementId: string,
    patch: ModifierBrouillonInput,
  ): Mouvement {
    this.orgService.verifierPermission(ctx, "finances.ecrire");
    const existant = this.store.lireMouvement(ctx, mouvementId);
    if (!existant) {
      throw new NotFoundError("Mouvement introuvable.");
    }
    if (existant.statut !== "brouillon") {
      throw new ConflictError("Un mouvement validé est immuable et ne peut être modifié.");
    }
    const compte = this.exigerCompteActif(ctx, existant.compteId);

    const sens = patch.sens ?? existant.sens;
    if (sens !== "entree" && sens !== "sortie") {
      throw new ValidationError(`Sens de mouvement invalide : "${sens}".`);
    }
    const montant =
      patch.montant !== undefined
        ? exigerMoneyPositifPourCompte(patch.montant, compte.devise)
        : existant.montant;
    const dateMetier =
      patch.dateMetier !== undefined
        ? normaliserDateMetier(patch.dateMetier)
        : existant.dateMetier;
    const libelle =
      patch.libelle !== undefined
        ? exigerTexteNonVide(patch.libelle, "libellé")
        : existant.libelle;

    const maj: Mouvement = Object.freeze({
      ...existant,
      sens,
      montant,
      dateMetier,
      libelle,
    });
    this.store.enregistrerMouvement(ctx, maj);
    return maj;
  }

  validerMouvement(ctx: Contexte, mouvementId: string): ResultatValidation {
    this.orgService.verifierPermission(ctx, "finances.valider");
    const existant = this.store.lireMouvement(ctx, mouvementId);
    if (!existant) {
      throw new NotFoundError("Mouvement introuvable.");
    }
    if (existant.statut === "valide") {
      throw new ConflictError("Ce mouvement est déjà validé.");
    }
    const compte = this.exigerCompteActif(ctx, existant.compteId);

    const valide: Mouvement = Object.freeze({
      ...existant,
      statut: "valide",
      valideLe: this.clock.now().toISOString(),
    });
    this.store.enregistrerMouvement(ctx, valide);

    const solde = this.calculerSoldeInterne(ctx, compte);
    this.auditer(ctx, "finances.mouvement.valide", "mouvement", valide.id, {
      compteId: compte.id,
      sens: valide.sens,
      montant: valide.montant.toString(),
      soldeNegatifSignale: solde.soldeNegatifSignale,
    });

    return Object.freeze({
      mouvement: valide,
      solde,
      soldeNegatifSignale: solde.soldeNegatifSignale,
    });
  }

  contreEcrire(ctx: Contexte, mouvementId: string, motif: string): Mouvement {
    this.orgService.verifierPermission(ctx, "finances.valider");
    const motifClean = exigerTexteNonVide(motif, "motif");

    const original = this.store.lireMouvement(ctx, mouvementId);
    if (!original) {
      throw new NotFoundError("Mouvement introuvable.");
    }
    if (original.statut !== "valide") {
      throw new ValidationError("Seul un mouvement validé peut être contre-écrit.");
    }
    if (original.source === "contre_ecriture") {
      throw new ValidationError(
        "Une contre-écriture ne s'annule pas ; saisissez un nouveau mouvement.",
      );
    }
    if (this.store.trouverContreEcriture(ctx, original.id)) {
      throw new ConflictError("Ce mouvement a déjà fait l'objet d'une contre-écriture.");
    }

    const compte = this.exigerCompteActif(ctx, original.compteId);
    const nowIso = this.clock.now().toISOString();
    const dateCorrection = dateDuJourUTC(this.clock);

    const inverse: Mouvement = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      compteId: compte.id,
      sens: original.sens === "entree" ? "sortie" : "entree",
      montant: original.montant,
      devise: original.devise,
      dateMetier: dateCorrection,
      creeLe: nowIso,
      valideLe: nowIso,
      statut: "valide",
      source: "contre_ecriture",
      libelle: `Contre-écriture : ${original.libelle}`,
      motif: motifClean,
      annuleId: original.id,
      lotId: null,
      tauxChange: null,
    });

    this.store.enregistrerMouvement(ctx, inverse);
    this.auditer(ctx, "finances.mouvement.contre_ecriture", "mouvement", inverse.id, {
      annuleId: original.id,
      compteId: compte.id,
      montant: inverse.montant.toString(),
      motif: motifClean,
      dateCorrection,
    });
    return inverse;
  }

  effectuerVirement(ctx: Contexte, input: VirementInput): ResultatVirement {
    this.orgService.verifierPermission(ctx, "finances.valider");
    if (input.compteSourceId === input.compteDestinationId) {
      throw new ValidationError("Les comptes source et destination doivent être distincts.");
    }
    const source = this.exigerCompteActif(ctx, input.compteSourceId);
    const destination = this.exigerCompteActif(ctx, input.compteDestinationId);

    if (source.devise !== destination.devise) {
      throw new ValidationError(
        `Virement impossible entre devises différentes (${source.devise} et ${destination.devise}) : utilisez le change.`,
      );
    }

    exigerMoneyPositifPourCompte(input.montant, source.devise);
    const dateMetier = normaliserDateMetier(input.dateMetier);
    const libelle = input.libelle
      ? exigerTexteNonVide(input.libelle, "libellé")
      : `Virement ${source.nom} → ${destination.nom}`;

    const lotId = this.idGen.nextId();
    const nowIso = this.clock.now().toISOString();

    const sortie: Mouvement = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      compteId: source.id,
      sens: "sortie",
      montant: input.montant,
      devise: source.devise,
      dateMetier,
      creeLe: nowIso,
      valideLe: nowIso,
      statut: "valide",
      source: "virement",
      libelle,
      motif: null,
      annuleId: null,
      lotId,
      tauxChange: null,
    });

    const entree: Mouvement = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      compteId: destination.id,
      sens: "entree",
      montant: input.montant,
      devise: destination.devise,
      dateMetier,
      creeLe: nowIso,
      valideLe: nowIso,
      statut: "valide",
      source: "virement",
      libelle,
      motif: null,
      annuleId: null,
      lotId,
      tauxChange: null,
    });

    this.store.enregistrerMouvementsAtomique(ctx, [sortie, entree]);
    const soldeSource = this.calculerSoldeInterne(ctx, source);

    this.auditer(ctx, "finances.virement.effectue", "lot", lotId, {
      compteSourceId: source.id,
      compteDestinationId: destination.id,
      montant: input.montant.toString(),
      soldeNegatifSignale: soldeSource.soldeNegatifSignale,
    });

    return Object.freeze({
      lotId,
      sortie,
      entree,
      soldeNegatifSignale: soldeSource.soldeNegatifSignale,
    });
  }

  effectuerChange(ctx: Contexte, input: ChangeInput): ResultatChange {
    this.orgService.verifierPermission(ctx, "finances.valider");
    if (input.compteSourceId === input.compteDestinationId) {
      throw new ValidationError("Les comptes source et destination doivent être distincts.");
    }
    const source = this.exigerCompteActif(ctx, input.compteSourceId);
    const destination = this.exigerCompteActif(ctx, input.compteDestinationId);

    if (source.devise === destination.devise) {
      throw new ValidationError(
        "Change impossible entre deux comptes de même devise : utilisez le virement.",
      );
    }

    exigerMoneyPositifPourCompte(input.montantSortie, source.devise);
    exigerMoneyPositifPourCompte(input.montantEntree, destination.devise);
    const dateMetier = normaliserDateMetier(input.dateMetier);
    const tauxChange = calculerTauxChange(input.montantSortie, input.montantEntree);
    const libelle = input.libelle
      ? exigerTexteNonVide(input.libelle, "libellé")
      : `Change ${source.devise} → ${destination.devise} (taux ${tauxChange})`;

    const lotId = this.idGen.nextId();
    const nowIso = this.clock.now().toISOString();

    const sortie: Mouvement = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      compteId: source.id,
      sens: "sortie",
      montant: input.montantSortie,
      devise: source.devise,
      dateMetier,
      creeLe: nowIso,
      valideLe: nowIso,
      statut: "valide",
      source: "change",
      libelle,
      motif: null,
      annuleId: null,
      lotId,
      tauxChange,
    });

    const entree: Mouvement = Object.freeze({
      id: this.idGen.nextId(),
      organisationId: ctx.organisationId,
      compteId: destination.id,
      sens: "entree",
      montant: input.montantEntree,
      devise: destination.devise,
      dateMetier,
      creeLe: nowIso,
      valideLe: nowIso,
      statut: "valide",
      source: "change",
      libelle,
      motif: null,
      annuleId: null,
      lotId,
      tauxChange,
    });

    this.store.enregistrerMouvementsAtomique(ctx, [sortie, entree]);
    const soldeSource = this.calculerSoldeInterne(ctx, source);

    this.auditer(ctx, "finances.change.effectue", "lot", lotId, {
      compteSourceId: source.id,
      compteDestinationId: destination.id,
      montantSortie: input.montantSortie.toString(),
      montantEntree: input.montantEntree.toString(),
      tauxChange,
      soldeNegatifSignale: soldeSource.soldeNegatifSignale,
    });

    return Object.freeze({
      lotId,
      sortie,
      entree,
      tauxChange,
      soldeNegatifSignale: soldeSource.soldeNegatifSignale,
    });
  }

  lireMouvement(ctx: Contexte, mouvementId: string): Mouvement {
    this.orgService.verifierPermission(ctx, "finances.lire");
    const mouvement = this.store.lireMouvement(ctx, mouvementId);
    if (!mouvement) {
      throw new NotFoundError("Mouvement introuvable.");
    }
    return mouvement;
  }

  listerMouvements(ctx: Contexte, filtre?: FiltreMouvements): readonly Mouvement[] {
    this.orgService.verifierPermission(ctx, "finances.lire");
    return this.store.listerMouvements(ctx, filtre);
  }

  calculerSolde(ctx: Contexte, compteId: string, jusquAu?: string): SoldeCompte {
    this.orgService.verifierPermission(ctx, "finances.lire");
    const compte = this.store.lireCompte(ctx, compteId);
    if (!compte) {
      throw new NotFoundError("Compte introuvable.");
    }
    return this.calculerSoldeInterne(ctx, compte, jusquAu);
  }
}
