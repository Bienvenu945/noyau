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
  PersonnesService,
  ValidationError,
} from "../src/noyau/index.js";

function creerEnvironnementV04(dateInitialeIso = "2026-03-01T10:00:00.000Z") {
  let currentIso = dateInitialeIso;
  let seq = 0;

  const clock: Clock = {
    now: () => new Date(currentIso),
  };

  const idGenerator: IdGenerator = {
    nextId: () => {
      seq += 1;
      return `v04-${seq}`;
    },
  };

  const store = new MemoryStore();
  const orgService = new OrganisationService(store, store, { clock, idGenerator });
  const personnesService = new PersonnesService(store, store, orgService, {
    clock,
    idGenerator,
  });
  const financesService = new FinancesService(store, store, orgService, {
    clock,
    idGenerator,
    personnesStore: store,
  });

  // Deux organisations fictives de secteurs différents
  const ecole = orgService.bootstrapOrganisation({
    nom: "École Les Palmiers",
    secteur: "education",
    nomAdmin: "Claire Directrice",
    identifiantAdmin: "claire@palmiers.edu",
  });

  const coop = orgService.bootstrapOrganisation({
    nom: "Coopérative Maraîchère",
    secteur: "agriculture",
    nomAdmin: "David Trésorier",
    identifiantAdmin: "david@maraiche.coop",
  });

  return {
    store,
    orgService,
    personnesService,
    financesService,
    ecole,
    coop,
    setClock: (iso: string) => {
      currentIso = iso;
    },
  };
}

test("tableau section 4 : recette encaissee, depense payee, virement et change", () => {
  const { financesService, ecole } = creerEnvironnementV04();
  const ctx = ecole.contexte;

  const caisseUsd = financesService.creerCompte(ctx, {
    nom: "Caisse Scolarité USD",
    type: "caisse",
    devise: "USD",
    ouverture: { montant: Money.from("100.00", "USD"), dateMetier: "2026-03-01" },
  });
  const banqueUsd = financesService.creerCompte(ctx, {
    nom: "Banque USD",
    type: "banque",
    devise: "USD",
  });
  const caisseCdf = financesService.creerCompte(ctx, {
    nom: "Caisse CDF",
    type: "caisse",
    devise: "CDF",
  });

  const catMinerval = financesService.creerCategorie(ctx, {
    nom: "Frais scolaires",
    type: "recette",
  });
  const catFournitures = financesService.creerCategorie(ctx, {
    nom: "Fournitures",
    type: "depense",
  });

  // 1. Recette encaissée : + compte, + recette
  const rec = financesService.enregistrerRecette(ctx, {
    compteId: caisseUsd.id,
    categorieId: catMinerval.id,
    montant: Money.from("50.00", "USD"),
    dateMetier: "2026-03-01",
    libelle: "Minerval élève #1",
  });
  assert.equal(rec.solde.solde.toString(), "150.00 USD");

  // 2. Dépense payée : - compte, + dépense
  const dep = financesService.enregistrerDepense(ctx, {
    compteId: caisseUsd.id,
    categorieId: catFournitures.id,
    montant: Money.from("30.00", "USD"),
    dateMetier: "2026-03-01",
    libelle: "Craies et cahiers",
  });
  assert.equal(dep.solde.solde.toString(), "120.00 USD");

  // 3. Virement : - puis +, ni recette ni dépense
  financesService.effectuerVirement(ctx, {
    compteSourceId: caisseUsd.id,
    compteDestinationId: banqueUsd.id,
    montant: Money.from("20.00", "USD"),
    dateMetier: "2026-03-01",
  });
  assert.equal(financesService.calculerSolde(ctx, caisseUsd.id).solde.toString(), "100.00 USD");
  assert.equal(financesService.calculerSolde(ctx, banqueUsd.id).solde.toString(), "20.00 USD");

  // 4. Change : - puis + avec taux, ni recette ni dépense
  financesService.effectuerChange(ctx, {
    compteSourceId: caisseUsd.id,
    compteDestinationId: caisseCdf.id,
    montantSortie: Money.from("10.00", "USD"),
    montantEntree: Money.from("28000.00", "CDF"),
    dateMetier: "2026-03-01",
  });
  assert.equal(financesService.calculerSolde(ctx, caisseUsd.id).solde.toString(), "90.00 USD");
  assert.equal(financesService.calculerSolde(ctx, caisseCdf.id).solde.toString(), "28000.00 CDF");

  // Totaux opérations : uniquement recette 50.00 USD et dépense 30.00 USD
  const totaux = financesService.calculerTotauxOperations(ctx);
  assert.equal(totaux.length, 1);
  assert.equal(totaux[0].devise, "USD");
  assert.equal(totaux[0].totalRecettes.toString(), "50.00 USD");
  assert.equal(totaux[0].totalDepenses.toString(), "30.00 USD");
  assert.equal(totaux[0].resultatNet.toString(), "20.00 USD");
});

test("tableau section 4 : recette attendue (creance) et depense non payee (dette), reglements partiels/totaux et trop-percu refuse", () => {
  const { financesService, ecole } = creerEnvironnementV04();
  const ctx = ecole.contexte;

  const caisse = financesService.creerCompte(ctx, {
    nom: "Caisse Principale",
    type: "caisse",
    devise: "USD",
    ouverture: { montant: Money.from("120.00", "USD"), dateMetier: "2026-03-01" },
  });
  const catCotisation = financesService.creerCategorie(ctx, {
    nom: "Cotisations",
    type: "recette",
  });
  const catLoyer = financesService.creerCategorie(ctx, {
    nom: "Loyer",
    type: "depense",
  });

  // Recette attendue (créance) : aucun effet compte ni recette avant règlement
  const creance = financesService.creerObligation(ctx, {
    nature: "recette",
    categorieId: catCotisation.id,
    principal: Money.from("100.00", "USD"),
    dateMetier: "2026-03-02",
    echeance: "2026-03-31",
    libelle: "Cotisation annuelle membre #1",
  });
  assert.equal(creance.obligation.sens, "creance");
  assert.equal(creance.mouvementInitial, null);
  assert.equal(financesService.calculerSolde(ctx, caisse.id).solde.toString(), "120.00 USD");
  assert.equal(financesService.calculerTotauxOperations(ctx).length, 0);

  // Règlement partiel 40.00 USD -> caisse 160.00, reste 60.00, recette 40.00
  const reg1 = financesService.reglerObligation(ctx, {
    obligationId: creance.obligation.id,
    compteId: caisse.id,
    montant: Money.from("40.00", "USD"),
    dateMetier: "2026-03-05",
  });
  assert.equal(reg1.solde.solde.toString(), "160.00 USD");
  assert.equal(reg1.etat.resteDu.toString(), "60.00 USD");
  assert.equal(reg1.etat.soldee, false);
  assert.equal(reg1.operation?.type, "recette");

  // Trop-perçu 70.00 > 60.00 refusé
  assert.throws(
    () =>
      financesService.reglerObligation(ctx, {
        obligationId: creance.obligation.id,
        compteId: caisse.id,
        montant: Money.from("70.00", "USD"),
        dateMetier: "2026-03-06",
      }),
    ValidationError,
  );

  // Règlement final 60.00 USD -> caisse 220.00, reste 0.00 (soldée)
  const reg2 = financesService.reglerObligation(ctx, {
    obligationId: creance.obligation.id,
    compteId: caisse.id,
    montant: Money.from("60.00", "USD"),
    dateMetier: "2026-03-10",
  });
  assert.equal(reg2.solde.solde.toString(), "220.00 USD");
  assert.equal(reg2.etat.resteDu.toString(), "0.00 USD");
  assert.equal(reg2.etat.soldee, true);

  // Dépense non payée (dette) 80.00 USD -> aucun effet avant règlement
  const dette = financesService.creerObligation(ctx, {
    nature: "depense",
    categorieId: catLoyer.id,
    principal: Money.from("80.00", "USD"),
    dateMetier: "2026-03-10",
    libelle: "Facture eau mars",
  });
  assert.equal(dette.obligation.sens, "dette");
  assert.equal(financesService.calculerSolde(ctx, caisse.id).solde.toString(), "220.00 USD");

  // Règlement partiel de dette 50.00 USD -> caisse 170.00, reste 30.00, dépense 50.00
  const regDette = financesService.reglerObligation(ctx, {
    obligationId: dette.obligation.id,
    compteId: caisse.id,
    montant: Money.from("50.00", "USD"),
    dateMetier: "2026-03-12",
  });
  assert.equal(regDette.solde.solde.toString(), "170.00 USD");
  assert.equal(regDette.etat.resteDu.toString(), "30.00 USD");
  assert.equal(regDette.operation?.type, "depense");

  const totaux = financesService.calculerTotauxOperations(ctx);
  assert.equal(totaux[0].totalRecettes.toString(), "100.00 USD");
  assert.equal(totaux[0].totalDepenses.toString(), "50.00 USD");
});

test("tableau section 4 : emprunt recu/rembourse et pret accorde/recupere ne sont ni recette ni depense", () => {
  const { financesService, coop } = creerEnvironnementV04();
  const ctx = coop.contexte;

  const caisseXaf = financesService.creerCompte(ctx, {
    nom: "Caisse Coop",
    type: "caisse",
    devise: "XAF",
    ouverture: { montant: Money.from("100000", "XAF"), dateMetier: "2026-03-01" },
  });

  // Emprunt reçu 200 000 XAF : +200 000 XAF en caisse, dette 200 000 XAF, 0 recette
  const emprunt = financesService.creerObligation(ctx, {
    nature: "emprunt",
    compteId: caisseXaf.id,
    principal: Money.from("200000", "XAF"),
    dateMetier: "2026-03-02",
    libelle: "Emprunt fonds de roulement",
  });
  assert.equal(emprunt.obligation.sens, "dette");
  assert.ok(emprunt.mouvementInitial);
  assert.equal(financesService.calculerSolde(ctx, caisseXaf.id).solde.toString(), "300000 XAF");

  // Remboursement partiel 80 000 XAF : caisse 220 000 XAF, reste 120 000 XAF, 0 dépense
  const remb = financesService.reglerObligation(ctx, {
    obligationId: emprunt.obligation.id,
    compteId: caisseXaf.id,
    montant: Money.from("80000", "XAF"),
    dateMetier: "2026-03-05",
  });
  assert.equal(remb.operation, null);
  assert.equal(remb.solde.solde.toString(), "220000 XAF");
  assert.equal(remb.etat.resteDu.toString(), "120000 XAF");

  // Prêt accordé 50 000 XAF : -50 000 XAF en caisse (170 000 XAF), créance 50 000 XAF, 0 dépense
  const pret = financesService.creerObligation(ctx, {
    nature: "pret",
    compteId: caisseXaf.id,
    principal: Money.from("50000", "XAF"),
    dateMetier: "2026-03-06",
    libelle: "Avance producteur",
  });
  assert.equal(pret.obligation.sens, "creance");
  assert.equal(financesService.calculerSolde(ctx, caisseXaf.id).solde.toString(), "170000 XAF");

  // Récupération du prêt 50 000 XAF : caisse 220 000 XAF, soldé, 0 recette
  const recup = financesService.reglerObligation(ctx, {
    obligationId: pret.obligation.id,
    compteId: caisseXaf.id,
    montant: Money.from("50000", "XAF"),
    dateMetier: "2026-03-10",
  });
  assert.equal(recup.operation, null);
  assert.equal(recup.etat.soldee, true);
  assert.equal(recup.solde.solde.toString(), "220000 XAF");

  // Aucune recette ni dépense générée
  assert.equal(financesService.calculerTotauxOperations(ctx).length, 0);
});

test("contre-ecriture d'un reglement neutralise le reglement et l'operation liee", () => {
  const { financesService, ecole, setClock } = creerEnvironnementV04(
    "2026-03-01T10:00:00.000Z",
  );
  const ctx = ecole.contexte;

  const caisse = financesService.creerCompte(ctx, {
    nom: "Caisse",
    type: "caisse",
    devise: "USD",
  });
  const cat = financesService.creerCategorie(ctx, {
    nom: "Scolarité",
    type: "recette",
  });
  const creance = financesService.creerObligation(ctx, {
    nature: "recette",
    categorieId: cat.id,
    principal: Money.from("100.00", "USD"),
    dateMetier: "2026-03-01",
    libelle: "Inscription",
  });

  const reg = financesService.reglerObligation(ctx, {
    obligationId: creance.obligation.id,
    compteId: caisse.id,
    montant: Money.from("40.00", "USD"),
    dateMetier: "2026-03-02",
  });
  assert.equal(financesService.consulterObligation(ctx, creance.obligation.id).resteDu.toString(), "60.00 USD");

  // Contre-écriture du mouvement de règlement
  setClock("2026-03-04T10:00:00.000Z");
  financesService.contreEcrire(ctx, reg.mouvement.id, "Chèque sans provision");

  const etatApres = financesService.consulterObligation(ctx, creance.obligation.id);
  assert.equal(etatApres.totalRegle.toString(), "0.00 USD");
  assert.equal(etatApres.resteDu.toString(), "100.00 USD");
  assert.equal(financesService.calculerSolde(ctx, caisse.id).solde.toString(), "0.00 USD");
  assert.equal(financesService.calculerTotauxOperations(ctx).length, 0);
});

test("categories, personneId optionnel, permissions et isolation V0.4", () => {
  const { store, orgService, personnesService, financesService, ecole, coop } =
    creerEnvironnementV04();

  const caisseEcole = financesService.creerCompte(ecole.contexte, {
    nom: "Caisse École",
    type: "caisse",
    devise: "USD",
  });
  const catRecette = financesService.creerCategorie(ecole.contexte, {
    nom: "Dons",
    type: "recette",
  });

  // Doublon de catégorie refusé
  assert.throws(
    () =>
      financesService.creerCategorie(ecole.contexte, {
        nom: "Dons",
        type: "recette",
      }),
    ConflictError,
  );

  // Catégorie désactivée refusée
  financesService.desactiverCategorie(ecole.contexte, catRecette.id);
  assert.throws(
    () =>
      financesService.enregistrerRecette(ecole.contexte, {
        compteId: caisseEcole.id,
        categorieId: catRecette.id,
        montant: Money.from("10.00", "USD"),
        dateMetier: "2026-03-01",
        libelle: "Don",
      }),
    ValidationError,
  );

  // Personne d'une autre organisation refusée
  const typeCoop = personnesService.creerTypePersonne(coop.contexte, "Producteur");
  const statutCoop = personnesService.creerStatutPersonne(coop.contexte, "Actif");
  const personneCoop = personnesService.creerPersonne(coop.contexte, {
    reference: "COOP-1",
    nom: "Kabila",
    typeId: typeCoop.id,
    statutId: statutCoop.id,
  });
  const catAct = financesService.creerCategorie(ecole.contexte, {
    nom: "Subventions",
    type: "recette",
  });
  assert.throws(
    () =>
      financesService.enregistrerRecette(ecole.contexte, {
        compteId: caisseEcole.id,
        categorieId: catAct.id,
        montant: Money.from("25.00", "USD"),
        dateMetier: "2026-03-01",
        libelle: "Subvention",
        personneId: personneCoop.id,
      }),
    NotFoundError,
  );

  // Isolation : coop ne voit pas les catégories/obligations d'école
  assert.equal(financesService.listerCategories(coop.contexte).length, 0);
  assert.equal(financesService.listerObligations(coop.contexte).length, 0);

  // Permission lecteur refusée sur création de catégorie
  const roleLecteur = orgService
    .listerRoles(ecole.contexte)
    .find((r) => r.nom === "lecteur");
  assert.ok(roleLecteur);
  const uLecteur = orgService.creerUtilisateur("lecteur@palmiers.edu", "Paul");
  orgService.ajouterMembre(ecole.contexte, uLecteur.id, roleLecteur.id);
  const ctxLecteur = orgService.ouvrirContexte(ecole.organisation.id, uLecteur.id);

  assert.throws(
    () =>
      financesService.creerCategorie(ctxLecteur, {
        nom: "Autre",
        type: "recette",
      }),
    PermissionDeniedError,
  );

  // Contrat de stockage : toutes les méthodes FINANCES_SCOPED_METHODS exigent Contexte
  for (const methodName of FINANCES_SCOPED_METHODS) {
    const fn = store[methodName] as (...args: unknown[]) => unknown;
    assert.throws(
      () => fn.call(store, null),
      ValidationError,
      `La méthode ${methodName} doit refuser un contexte null`,
    );
  }
});
