import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type Clock,
  ConflictError,
  FINANCES_SCOPED_METHODS,
  FinancesService,
  type IdGenerator,
  MemoryStore,
  Money,
  NotFoundError,
  OrganisationService,
  PermissionDeniedError,
  ValidationError,
} from "../src/noyau/index.js";

function creerEnvironnementV03(dateInitialeIso = "2026-01-05T10:00:00.000Z") {
  let currentIso = dateInitialeIso;
  let seq = 0;

  const clock: Clock = {
    now: () => new Date(currentIso),
  };

  const idGenerator: IdGenerator = {
    nextId: () => {
      seq += 1;
      return `fin-${seq}`;
    },
  };

  const store = new MemoryStore();
  const orgService = new OrganisationService(store, store, { clock, idGenerator });
  const financesService = new FinancesService(store, store, orgService, {
    clock,
    idGenerator,
  });

  // Deux organisations de secteurs différents
  const asso = orgService.bootstrapOrganisation({
    nom: "Club Sportif Horizon",
    secteur: "sport",
    nomAdmin: "Alice Admin",
    identifiantAdmin: "alice@horizon.org",
  });

  const coop = orgService.bootstrapOrganisation({
    nom: "Coopérative Cacao Sud",
    secteur: "agriculture",
    nomAdmin: "Bruno Admin",
    identifiantAdmin: "bruno@cacao.org",
  });

  return {
    store,
    orgService,
    financesService,
    asso,
    coop,
    setClock: (iso: string) => {
      currentIso = iso;
    },
  };
}

test("journal vide, ouverture unique, brouillon sans effet, validation et immuabilite", () => {
  const { financesService, asso } = creerEnvironnementV03("2026-01-05T10:00:00.000Z");
  const ctx = asso.contexte;

  const caisse = financesService.creerCompte(ctx, {
    nom: "Caisse principale",
    type: "caisse",
    devise: "USD",
  });

  // Journal vide
  const soldeVide = financesService.calculerSolde(ctx, caisse.id);
  assert.equal(soldeVide.solde.toString(), "0.00 USD");
  assert.equal(soldeVide.nombreMouvementsValides, 0);
  assert.equal(soldeVide.soldeNegatifSignale, false);

  // Ouverture datée du 2026-01-01
  financesService.enregistrerOuverture(ctx, {
    compteId: caisse.id,
    montant: Money.from("100.00", "USD"),
    dateMetier: "2026-01-01",
  });

  // Une seconde ouverture sur le même compte est refusée
  assert.throws(
    () =>
      financesService.enregistrerOuverture(ctx, {
        compteId: caisse.id,
        montant: Money.from("50.00", "USD"),
        dateMetier: "2026-01-01",
      }),
    ConflictError,
  );

  // Brouillon de sortie : sans effet sur le solde
  const brouillon = financesService.creerBrouillon(ctx, {
    compteId: caisse.id,
    sens: "sortie",
    montant: Money.from("40.00", "USD"),
    dateMetier: "2026-01-02",
    libelle: "Achat ballons",
  });
  assert.equal(brouillon.statut, "brouillon");
  assert.equal(financesService.calculerSolde(ctx, caisse.id).solde.toString(), "100.00 USD");

  // Modification du brouillon possible avant validation
  const modifie = financesService.modifierBrouillon(ctx, brouillon.id, {
    libelle: "Achat ballons et filets",
  });
  assert.equal(modifie.libelle, "Achat ballons et filets");

  // Validation : solde passe à 60.00 USD
  const res = financesService.validerMouvement(ctx, brouillon.id);
  assert.equal(res.mouvement.statut, "valide");
  assert.equal(res.solde.solde.toString(), "60.00 USD");
  assert.equal(res.soldeNegatifSignale, false);

  // Un mouvement validé est immuable
  assert.throws(
    () =>
      financesService.modifierBrouillon(ctx, brouillon.id, {
        montant: Money.from("10.00", "USD"),
      }),
    ConflictError,
  );
});

test("contre-ecriture datee du jour, solde a une date passee, double annulation refusee", () => {
  const { financesService, asso, setClock } = creerEnvironnementV03(
    "2026-01-05T12:00:00.000Z",
  );
  const ctx = asso.contexte;

  const caisse = financesService.creerCompte(ctx, {
    nom: "Caisse USD",
    type: "caisse",
    devise: "USD",
    ouverture: {
      montant: Money.from("100.00", "USD"),
      dateMetier: "2026-01-01",
    },
  });

  const sortie = financesService.creerBrouillon(ctx, {
    compteId: caisse.id,
    sens: "sortie",
    montant: Money.from("40.00", "USD"),
    dateMetier: "2026-01-02",
    libelle: "Frais de transport",
  });
  financesService.validerMouvement(ctx, sortie.id);

  // Le 2026-01-05, on contre-écrit la sortie
  setClock("2026-01-05T15:30:00.000Z");
  const inverse = financesService.contreEcrire(ctx, sortie.id, "Erreur de saisie");
  assert.equal(inverse.sens, "entree");
  assert.equal(inverse.montant.toString(), "40.00 USD");
  assert.equal(inverse.dateMetier, "2026-01-05");
  assert.equal(inverse.annuleId, sortie.id);
  assert.equal(inverse.source, "contre_ecriture");
  assert.equal(inverse.motif, "Erreur de saisie");

  // Solde à une date passée (2026-01-02) : 100 - 40 = 60.00 USD
  const soldePasse = financesService.calculerSolde(ctx, caisse.id, "2026-01-02");
  assert.equal(soldePasse.solde.toString(), "60.00 USD");

  // Solde au 2026-01-05 : 100 - 40 + 40 = 100.00 USD (original et inverse comptés)
  const soldeJour = financesService.calculerSolde(ctx, caisse.id, "2026-01-05");
  assert.equal(soldeJour.solde.toString(), "100.00 USD");
  assert.equal(soldeJour.totalEntrees.toString(), "140.00 USD");
  assert.equal(soldeJour.totalSorties.toString(), "40.00 USD");

  // Double contre-écriture refusée
  assert.throws(
    () => financesService.contreEcrire(ctx, sortie.id, "Deuxième fois"),
    ConflictError,
  );

  // Contre-écriture d'une contre-écriture refusée
  assert.throws(
    () => financesService.contreEcrire(ctx, inverse.id, "Annuler l'annulation"),
    ValidationError,
  );
});

test("virement meme devise, total inchange, et change multi-devises avec taux conserve", () => {
  const { financesService, asso } = creerEnvironnementV03("2026-01-10T09:00:00.000Z");
  const ctx = asso.contexte;

  const caisseUsd = financesService.creerCompte(ctx, {
    nom: "Caisse USD",
    type: "caisse",
    devise: "USD",
    ouverture: { montant: Money.from("300.00", "USD"), dateMetier: "2026-01-01" },
  });
  const banqueUsd = financesService.creerCompte(ctx, {
    nom: "Banque USD",
    type: "banque",
    devise: "USD",
    ouverture: { montant: Money.from("50.00", "USD"), dateMetier: "2026-01-01" },
  });
  const caisseCdf = financesService.creerCompte(ctx, {
    nom: "Caisse CDF",
    type: "caisse",
    devise: "CDF",
  });

  // Virement 200.00 USD : Caisse 100.00 USD, Banque 250.00 USD, total 350.00 USD
  const vir = financesService.effectuerVirement(ctx, {
    compteSourceId: caisseUsd.id,
    compteDestinationId: banqueUsd.id,
    montant: Money.from("200.00", "USD"),
    dateMetier: "2026-01-10",
  });
  assert.equal(vir.sortie.lotId, vir.entree.lotId);
  assert.equal(financesService.calculerSolde(ctx, caisseUsd.id).solde.toString(), "100.00 USD");
  assert.equal(financesService.calculerSolde(ctx, banqueUsd.id).solde.toString(), "250.00 USD");

  // Virement inter-devises refusé
  assert.throws(
    () =>
      financesService.effectuerVirement(ctx, {
        compteSourceId: caisseUsd.id,
        compteDestinationId: caisseCdf.id,
        montant: Money.from("10.00", "USD"),
        dateMetier: "2026-01-10",
      }),
    ValidationError,
  );

  // Change : 100.00 USD -> 280000.00 CDF (taux = 2800)
  const chg = financesService.effectuerChange(ctx, {
    compteSourceId: caisseUsd.id,
    compteDestinationId: caisseCdf.id,
    montantSortie: Money.from("100.00", "USD"),
    montantEntree: Money.from("280000.00", "CDF"),
    dateMetier: "2026-01-10",
  });
  assert.equal(chg.tauxChange, "2800");
  assert.equal(chg.sortie.tauxChange, "2800");
  assert.equal(chg.entree.tauxChange, "2800");
  assert.equal(financesService.calculerSolde(ctx, caisseUsd.id).solde.toString(), "0.00 USD");
  assert.equal(financesService.calculerSolde(ctx, caisseCdf.id).solde.toString(), "280000.00 CDF");
});

test("montant nul/negatif/float refuse, caisse negative signalee, compte desactive bloque nouveaux mouvements", () => {
  const { financesService, coop } = creerEnvironnementV03("2026-02-01T10:00:00.000Z");
  const ctx = coop.contexte;

  const caisseXaf = financesService.creerCompte(ctx, {
    nom: "Caisse Coopérative",
    type: "caisse",
    devise: "XAF",
    ouverture: { montant: Money.from("20000", "XAF"), dateMetier: "2026-02-01" },
  });

  // Montant nul ou négatif refusé
  assert.throws(
    () =>
      financesService.creerBrouillon(ctx, {
        compteId: caisseXaf.id,
        sens: "sortie",
        montant: Money.zero("XAF"),
        dateMetier: "2026-02-01",
        libelle: "Nul",
      }),
    ValidationError,
  );
  assert.throws(
    () =>
      financesService.creerBrouillon(ctx, {
        compteId: caisseXaf.id,
        sens: "sortie",
        montant: Money.from("-500", "XAF"),
        dateMetier: "2026-02-01",
        libelle: "Négatif",
      }),
    ValidationError,
  );

  // Float refusé dès Money.from
  assert.throws(() => Money.from(12.5, "USD"), ValidationError);

  // Caisse négative signalée lors de la validation
  const sortie = financesService.creerBrouillon(ctx, {
    compteId: caisseXaf.id,
    sens: "sortie",
    montant: Money.from("30000", "XAF"),
    dateMetier: "2026-02-01",
    libelle: "Avance récolte",
  });
  const res = financesService.validerMouvement(ctx, sortie.id);
  assert.equal(res.solde.solde.toString(), "-10000 XAF");
  assert.equal(res.soldeNegatifSignale, true);

  // Désactivation du compte : refuse de nouveaux mouvements mais reste consultable
  financesService.desactiverCompte(ctx, caisseXaf.id);
  assert.throws(
    () =>
      financesService.creerBrouillon(ctx, {
        compteId: caisseXaf.id,
        sens: "entree",
        montant: Money.from("5000", "XAF"),
        dateMetier: "2026-02-02",
        libelle: "Après désactivation",
      }),
    ValidationError,
  );
  assert.equal(financesService.calculerSolde(ctx, caisseXaf.id).solde.toString(), "-10000 XAF");
});

test("permissions finances, isolation inter-organisations et contrat de stockage", () => {
  const { store, orgService, financesService, asso, coop } = creerEnvironnementV03();

  // Créer un lecteur dans asso
  const roleLecteur = orgService
    .listerRoles(asso.contexte)
    .find((r) => r.nom === "lecteur");
  assert.ok(roleLecteur);
  const uLecteur = orgService.creerUtilisateur("lea@horizon.org", "Léa Lectrice");
  orgService.ajouterMembre(asso.contexte, uLecteur.id, roleLecteur.id);
  const ctxLecteur = orgService.ouvrirContexte(asso.organisation.id, uLecteur.id);

  const compteAsso = financesService.creerCompte(asso.contexte, {
    nom: "Caisse Asso",
    type: "caisse",
    devise: "USD",
  });

  // Lecteur peut lire mais pas écrire
  assert.equal(financesService.listerComptes(ctxLecteur).length, 1);
  assert.throws(
    () =>
      financesService.creerCompte(ctxLecteur, {
        nom: "Autre",
        type: "caisse",
        devise: "USD",
      }),
    PermissionDeniedError,
  );

  // Isolation : coop ne voit pas le compte d'asso
  assert.equal(financesService.listerComptes(coop.contexte).length, 0);
  assert.throws(
    () => financesService.lireCompte(coop.contexte, compteAsso.id),
    NotFoundError,
  );
  assert.throws(
    () => financesService.calculerSolde(coop.contexte, compteAsso.id),
    NotFoundError,
  );

  // Stockage refuse l'écrasement d'un compte d'une autre organisation
  assert.throws(
    () =>
      store.enregistrerCompte(coop.contexte, {
        ...compteAsso,
        organisationId: coop.organisation.id,
      }),
    ValidationError,
  );

  // Contrat de stockage : chaque méthode de FINANCES_SCOPED_METHODS exige un Contexte valide
  for (const methodName of FINANCES_SCOPED_METHODS) {
    const fn = store[methodName] as (...args: unknown[]) => unknown;
    assert.throws(
      () => fn.call(store, undefined),
      ValidationError,
      `La méthode ${methodName} doit refuser un contexte manquant`,
    );
  }
});
